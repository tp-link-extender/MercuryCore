package ledger

import (
	"bytes"
	"encoding/binary"
	"errors"
	"fmt"

	bolt "go.etcd.io/bbolt"
)

// purchaseBucketName maps each purchase key to what was bought and the ID of the transfer that bought it.
// Keys are kept apart from transfer IDs, so a retry is recognised without a caller choosing where its transfer is replayed. Replay only reads the ledger bucket, so ledgers without keys load as before.
const purchaseBucketName = "purchases"

var purchaseBucketNameBytes = []byte(purchaseBucketName)

var (
	ErrPurchaseKeyReused = errors.New("purchase key was already used for a different purchase")
	ErrPurchaseQuantity = errors.New("only limited assets can be bought in quantities other than one")
	ErrPurchaseSource = errors.New("source does not sell anything")
)

// purchase identifies a purchase that may be retried. A nil purchase has no key, so repeating it buys again.
type purchase struct {
	key, request []byte
}

// newPurchase binds a key to its buyer, so users can't affect each other's keys, and to everything they agreed to.
func newPurchase(u User, src Source, priceEach, qty Quantity, key string) *purchase {
	request := &bytes.Buffer{}

	SerialiseItem(src, request)
	binary.Write(request, binary.BigEndian, uint64(priceEach))
	binary.Write(request, binary.BigEndian, uint64(qty))

	return &purchase{
		key: append(ownerIndexPrefix(u), key...),
		request: request.Bytes(),
	}
}

// find returns the transfer that already completed this purchase, if there is one.
func (p *purchase) find(db *bolt.DB) (tid TransferID, found bool, err error) {
	err = db.View(func(tx *bolt.Tx) error {
		bucket := tx.Bucket(purchaseBucketNameBytes)
		if bucket == nil {
			return nil
		}

		v := bucket.Get(p.key)
		if v == nil {
			return nil
		}

		id, ok := bytes.CutPrefix(v, p.request)
		if !ok {
			return ErrPurchaseKeyReused
		}

		found = true
		tid, err = DeserialiseTransferID(id)

		return err
	})

	return tid, found, err
}

func (p *purchase) record(tx *bolt.Tx, tid TransferID) error {
	bucket, err := tx.CreateBucketIfNotExists(purchaseBucketNameBytes)
	if err != nil {
		return fmt.Errorf("create purchase bucket: %w", err)
	}

	if err := bucket.Put(p.key, append(bytes.Clone(p.request), tid.Serialise()...)); err != nil {
		return fmt.Errorf("put purchase key: %w", err)
	}

	return nil
}

// transferPurchase applies a purchase, or returns the original transfer if it was already completed under the same key.
// The lookup, the transfer and the key share one lock, and the last two one database transaction, so a purchase can neither be repeated nor recorded without happening.
func (l *Ledger) transferPurchase(p *purchase, prepare func(*State) (Transfer, error)) (TransferID, error) {
	l.mu.Lock()

	defer l.mu.Unlock()

	if p != nil {
		if tid, found, err := p.find(l.db); err != nil || found {
			return tid, err
		}
	}

	t, err := prepare(&l.state)
	if err != nil {
		return TransferID{}, err
	}

	tid := l.nextTransferID()

	return tid, l.applyLocked(tid, t, p)
}

// Purchase buys from any source. Repeating it with the same key returns the original transfer without charging again, and reusing the key for anything else fails.
func (e *Economy) Purchase(u User, src Source, priceEach, qty Quantity, key string) (tid TransferID, err error) {
	p := newPurchase(u, src, priceEach, qty, key)

	if src, ok := src.(LimitedSource); ok {
		_, tid, err = e.buyLimitedAsset(u, src, priceEach, qty, p)
		return tid, err
	}

	if qty != 1 {
		return tid, ErrPurchaseQuantity
	}

	switch src := src.(type) {
	case UnlimitedSource:
		_, tid, err = e.buyUnlimitedAsset(u, src, priceEach, p)
	case PackageSource:
		_, tid, err = e.buyPackage(u, src, priceEach, p)
	default:
		return tid, ErrPurchaseSource
	}

	return tid, err
}
