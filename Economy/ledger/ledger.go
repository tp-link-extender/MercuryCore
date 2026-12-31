package ledger

import (
	"bytes"
	"fmt"
	"sync"
	"time"

	bolt "go.etcd.io/bbolt"
)

type Ledger struct {
	// mu guards state. Transfers hold the write lock for the whole check, persist and apply sequence, so no two transfers can validate against the same state.
	mu sync.RWMutex
	db *bolt.DB
	state State
}

const bucketName = "ledger"

var bucketNameBytes = []byte(bucketName)

// AllManyItems returns a copy of every many-per-owner item and its owner quantities.
// It is read-only and intended for administrative snapshots.
func (l *Ledger) AllManyItems() map[CanOwnMany]OwnersMany {
	l.mu.RLock()

	defer l.mu.RUnlock()

	out := make(map[CanOwnMany]OwnersMany, len(l.state.itemOwnersMany))

	for item, owners := range l.state.itemOwnersMany {
		out[item] = owners.clone()
	}

	return out
}

// AllOneItems returns a copy of every one-per-owner item that currently has at least one owner.
// It is read-only and intended for administrative snapshots.
func (l *Ledger) AllOneItems() map[CanOwnOne]OwnersOne {
	l.mu.RLock()

	defer l.mu.RUnlock()

	out := make(map[CanOwnOne]OwnersOne, len(l.state.itemOwnersOne))

	for item, owners := range l.state.itemOwnersOne {
		out[item] = owners.clone()
	}

	return out
}

func (l *Ledger) Close() error {
	l.mu.Lock()

	defer l.mu.Unlock()

	l.state = {}

	return l.db.Close()
}

func (l *Ledger) GetUserLastStipend(u User) (TransferID, bool) {
	l.mu.RLock()

	defer l.mu.RUnlock()

	tid, ok := l.state.userLastStipend[u]

	return tid, ok
}

func (l *Ledger) Inventory(id Owner) Items {
	l.mu.RLock()

	defer l.mu.RUnlock()

	return l.state.snapshotInventory(id)
}

// LimitedSources includes sold-out sources, whose owners still hold the source.
func (l *Ledger) LimitedSources() ItemsOne {
	l.mu.RLock()

	defer l.mu.RUnlock()

	items := ItemsOne{}

	for item, owners := range l.state.itemOwnersOne {
		if src, ok := item.(LimitedSource); ok && len(*owners) > 0 {
			items.Add(src)
		}
	}

	return items
}

func (l *Ledger) OwnersMany(i CanOwnMany) OwnersMany {
	l.mu.RLock()

	defer l.mu.RUnlock()

	return l.state.snapshotOwnersMany(i)
}

func (l *Ledger) OwnersOne(i CanOwnOne) OwnersOne {
	l.mu.RLock()

	defer l.mu.RUnlock()

	return l.state.snapshotOwnersOne(i)
}

func (l *Ledger) OwnsMany(o Owner, i CanOwnMany) Quantity {
	l.mu.RLock()

	defer l.mu.RUnlock()

	inv, ok := l.state.ownerItems[o]
	if !ok {
		return 0
	}

	return inv.Many[i]
}

func (l *Ledger) OwnsOne(o Owner, i CanOwnOne) bool {
	l.mu.RLock()

	defer l.mu.RUnlock()

	return l.state.ownsOne(o, i)
}

func (l *Ledger) PackageContents(src PackageSource) ItemsOne {
	l.mu.RLock()

	defer l.mu.RUnlock()

	return l.state.packageContents(src)
}

func (l *Ledger) PackageItems() ItemsOne {
	l.mu.RLock()

	defer l.mu.RUnlock()

	return l.state.PackageItems()
}

// nextTransferID returns an ID which sorts after every transfer in the ledger. The caller must hold l.mu until the transfer is applied.
// Transfers are replayed in ID order when the ledger is opened, so an ID made outside the lock, or after the clock steps back, could put a payment before the income it spends and leave the ledger unable to load.
func (l *Ledger) nextTransferID() TransferID {
	tid := MakeTransferID()
	tid.timestamp = max(tid.timestamp, l.state.lastTimestamp+1)

	return tid
}

// transferPrepared builds the transfer inside the lock, so anything read from state to build it can't change before it is applied.
// prepare must only use the State it is given, not call back into Ledger methods that take the lock.
func (l *Ledger) transferPrepared(prepare func(*State) (Transfer, error)) (TransferID, error) {
	return l.transferPurchase(nil, prepare)
}

// transferNew applies a transfer under a new ID.
func (l *Ledger) transferNew(t Transfer) (TransferID, error) {
	return l.transferPrepared(func(*State) (Transfer, error) {
		return t, nil
	})
}

// transferWithCheck locks the ledger, runs check against the current state, then validates, persists and applies the transfer.
// Keeping the check inside the lock is what stops two concurrent requests from both acting on the same pre-transfer state.
func (l *Ledger) transferWithCheck(t Transfer, check func(*State) error) (TransferID, error) {
	return l.transferPrepared(func(s *State) (Transfer, error) {
		return t, check(s)
	})
}

func (s *State) applyKVPair() func(k, v []byte) error {
	return func(k, v []byte) error {
		tid, err := DeserialiseTransferID(k)
		if err != nil {
			return fmt.Errorf("decode transfer ID: %w", err)
		}

		// decode v into Transfer
		t, err := DeserialiseTransfer(bytes.NewReader(v))
		if err != nil {
			return fmt.Errorf("decode transfer %v: %w", tid, err)
		}

		if err := t.Valid(); err != nil {
			return fmt.Errorf("invalid transfer with ID %v: %w", tid, err)
		}

		// apply transfer to state
		if err := s.tryApply(tid, t); err != nil {
			return fmt.Errorf("apply transfer %v: %w", tid, err)
		}

		return nil
	}
}

// putTransfer stores a transfer and indexes it under its owners.
func putTransfer(tx *bolt.Tx, tid TransferID, t Transfer) error {
	bucket, err := tx.CreateBucketIfNotExists(bucketNameBytes)
	if err != nil {
		return fmt.Errorf("create bucket: %w", err)
	}

	key := tid.Serialise()
	// The key is the idempotency guard: reapplying a transfer ID must fail rather than overwrite the stored transfer and apply its effects twice.
	if bucket.Get(key) != nil {
		return fmt.Errorf("%w: %v", ErrDuplicateTransferID, tid)
	}

	buf := &bytes.Buffer{}

	if err := t.Serialise(buf); err != nil {
		return fmt.Errorf("serialise transfer: %w", err)
	}

	if err := bucket.Put(key, buf.Bytes()); err != nil {
		return fmt.Errorf("put transfer: %w", err)
	}

	return indexTransfer(tx, tid, t)
}

// applyLocked validates, persists and applies a transfer, along with the key of the purchase it completes, if any. The caller must hold l.mu.
func (l *Ledger) applyLocked(tid TransferID, t Transfer, p *purchase) error {
	if err := l.state.duplicateMint(t); err != nil {
		return fmt.Errorf("validate transfer: %w", err)
	}

	// Process the transfer
	if err := l.state.CanApply(t); err != nil {
		return fmt.Errorf("validate transfer: %w", err)
	}

	// Append the transfer to the database
	err := l.db.Update(func(tx *bolt.Tx) error {
		if err := putTransfer(tx, tid, t); err != nil {
			return err
		}

		if p != nil {
			return p.record(tx, tid)
		}

		return nil
	})
	if err != nil {
		return fmt.Errorf("append transfer to db: %w", err)
	}
	// Apply the transfer to the in-memory state
	l.state.commit(tid, t)

	return nil
}

// Transfer applies a transfer under an ID chosen by the caller, for transfers which are retried with the same ID.
// The transfer is replayed in the position its ID gives it, so it must not depend on any transfer with a later ID.
func (l *Ledger) Transfer(tid TransferID, t Transfer) error {
	l.mu.Lock()

	defer l.mu.Unlock()

	return l.applyLocked(tid, t, nil)
}

// transferBatchLocked validates every transfer against a copy of state, then persists and applies them together. The caller must hold l.mu.
func (l *Ledger) transferBatchLocked(tids []TransferID, transfers []Transfer, allowStipends bool, save func(*bolt.Tx) error) error {
	if len(tids) != len(transfers) {
		return fmt.Errorf("batch has %d transfer IDs for %d transfers", len(tids), len(transfers))
	}

	if len(transfers) == 0 {
		return nil
	}

	// Cheap read-only preconditions first, so an unaffordable or invalid batch doesn't pay for a full clone of the ledger
	if !allowStipends {
		for i, t := range transfers {
			if err := l.state.CanApply(t); err != nil {
				return fmt.Errorf("validate transfer %d (%v): %w", i, tids[i], err)
			}
		}
	}

	// dry run on a copy, so a failure in the second transfer leaves no trace of the first
	tmp := l.state.clone()

	for i, t := range transfers {
		if t.Stipend() && !allowStipends {
			return fmt.Errorf("transfer %d: stipend transfers cannot be batched", i)
		}

		if err := tmp.duplicateMint(t); err != nil {
			return fmt.Errorf("validate transfer %d (%v): %w", i, tids[i], err)
		}

		if err := tmp.tryApply(tids[i], t); err != nil {
			return fmt.Errorf("validate transfer %d (%v): %w", i, tids[i], err)
		}
	}

	// persist all transfers in one bbolt transaction, so an error in any of them, such as a duplicate ID, leaves nothing persisted
	err := l.db.Update(func(tx *bolt.Tx) error {
		for i, t := range transfers {
			if err := putTransfer(tx, tids[i], t); err != nil {
				return fmt.Errorf("transfer %d: %w", i, err)
			}
		}

		if save != nil {
			return save(tx)
		}

		return nil
	})
	if err != nil {
		return fmt.Errorf("append transfers to db: %w", err)
	}

	// validation already passed on the copy, so applying to live state can't fail
	for i, t := range transfers {
		l.state.commit(tids[i], t)
	}

	return nil
}

// Import applies a trusted batch of prepared transfers, including stipend-shaped mints, for state migration.
// Like transferBatch, either the whole batch lands or none of it does.
func (l *Ledger) Import(tids []TransferID, transfers []Transfer) error {
	l.mu.Lock()

	defer l.mu.Unlock()

	return l.transferBatchLocked(tids, transfers, true, nil)
}

// transferBatch applies transfers together under new IDs, in order.
// Either the whole batch lands or none of it does, which is what multi-transfer operations like source creation need.
func (l *Ledger) commitBatchLocked(save func(*bolt.Tx) error, transfers ...Transfer) ([]TransferID, error) {
	if len(transfers) == 0 && save != nil {
		return nil, l.db.Update(save)
	}

	tids := make([]TransferID, len(transfers))

	for i := range tids {
		tids[i] = l.nextTransferID()
		// The clock can step back between two IDs, so they count up from the first
		tids[i].timestamp = tids[0].timestamp + uint64(i)
	}

	return tids, l.transferBatchLocked(tids, transfers, false, save)
}

func (l *Ledger) transferBatch(transfers ...Transfer) ([]TransferID, error) {
	l.mu.Lock()

	defer l.mu.Unlock()

	return l.commitBatchLocked(nil, transfers...)
}

func readState(db *bolt.DB) (State, error) {
	s := makeState()
	err := db.View(func(tx *bolt.Tx) error {
		bucket := tx.Bucket(bucketNameBytes)
		if bucket == nil {
			return nil // empty state
		}

		return bucket.ForEach(s.applyKVPair())
	})

	return s, err
}

func openLedger(dbPath string, options *bolt.Options) (*Ledger, error) {
	db, err := bolt.Open(dbPath, 0o600, options)
	if err != nil {
		return nil, fmt.Errorf("open db: %w", err)
	}

	s, err := readState(db)
	if err != nil {
		db.Close()
		return nil, fmt.Errorf("read state: %w", err)
	}

	l := &Ledger{
		db: db,
		state: s,
	}
	if err := l.loadPending(); err != nil {
		db.Close()
		return nil, fmt.Errorf("load trades: %w", err)
	}
	return l, nil
}

// OpenLedgerForVerification replays a freshly built database without repairing missing transfers or indices.
func OpenLedgerForVerification(dbPath string, timeout time.Duration) (*Ledger, error) {
	return openLedger(dbPath, &bolt.Options{ReadOnly: true, Timeout: timeout})
}

// NewLedgerWithTimeout opens a ledger, waiting at most timeout for another process to release the bbolt file.
// A zero timeout waits indefinitely.
func NewLedgerWithTimeout(dbPath string, timeout time.Duration) (*Ledger, error) {
	l, err := openLedger(dbPath, &bolt.Options{Timeout: timeout})
	if err != nil {
		return nil, err
	}
	db := l.db
	if err := l.backfillOwnerIndex(); err != nil {
		db.Close()
		return nil, fmt.Errorf("backfill owner history index: %w", err)
	}

	if err := l.backfillClosures(); err != nil {
		db.Close()
		return nil, fmt.Errorf("backfill limited closures: %w", err)
	}

	if err := l.backfillResales(); err != nil {
		db.Close()
		return nil, fmt.Errorf("backfill resale history: %w", err)
	}

	if err := l.backfillCreatorCopies(); err != nil {
		db.Close()
		return nil, fmt.Errorf("backfill creator copies: %w", err)
	}

	return l, nil
}

func NewLedger(dbPath string) (*Ledger, error) {
	return NewLedgerWithTimeout(dbPath, 0)
}
