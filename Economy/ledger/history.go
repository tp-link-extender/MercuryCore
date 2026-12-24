package ledger

import (
	"bytes"
	"fmt"

	bolt "go.etcd.io/bbolt"
)

// ownerHistoryBucketName indexes transfers by owner (serialised owner,
// then transfer ID) so per-owner history does not scan every transfer.
const ownerHistoryBucketName = "ownerHistory"

var ownerHistoryBucketNameBytes = []byte(ownerHistoryBucketName)

func (l *Ledger) GetTransfer(tid TransferID) (t Transfer, err error) {
	return t, l.db.View(func(tx *bolt.Tx) error {
		bucket := tx.Bucket(bucketNameBytes)
		if bucket == nil {
			return nil
		}

		v := bucket.Get(tid.Serialise())
		if v == nil {
			return nil
		}

		var err2 error

		t, err2 = DeserialiseTransfer(bytes.NewReader(v))
		if err2 != nil {
			return fmt.Errorf("decode transfer: %w", err2)
		}

		return nil
	})
}

// decodeTransfer reads one entry of the ledger bucket.
func decodeTransfer(k, v []byte) (TransferWithID, error) {
	t, err := DeserialiseTransfer(bytes.NewReader(v))
	if err != nil {
		return TransferWithID{}, fmt.Errorf("decode transfer: %w", err)
	}

	id, err := DeserialiseTransferID(k)
	if err != nil {
		return TransferWithID{}, fmt.Errorf("decode transfer ID: %w", err)
	}

	return TransferWithID{
		ID: id,
		Transfer: t,
	}, nil
}

func (l *Ledger) TransferHistory(n int) (twids []TransferWithID, err error) {
	// funky return ordering
	return twids, l.db.View(func(tx *bolt.Tx) error {
		bucket := tx.Bucket(bucketNameBytes)
		if bucket == nil {
			return nil // no transfers
		}

		c := bucket.Cursor()

		for k, v := c.Last(); v != nil && len(twids) < n; k, v = c.Prev() {
			twid, err := decodeTransfer(k, v)
			if err != nil {
				return err
			}

			twids = append(twids, twid)
		}

		return nil
	})
}

// ownerIndexPrefix returns the index key prefix for an owner: their
// serialised item bytes, which sort before every transfer ID suffix.
func ownerIndexPrefix(o Owner) []byte {
	buf := &bytes.Buffer{}

	SerialiseItem(o, buf)

	return buf.Bytes()
}

func (l *Ledger) TransferHistoryOwner(n int, o Owner) (twids []TransferWithID, err error) {
	if n <= 0 {
		return nil, nil
	}

	prefix := ownerIndexPrefix(o)

	return twids, l.db.View(func(tx *bolt.Tx) error {
		index := tx.Bucket(ownerHistoryBucketNameBytes)
		bucket := tx.Bucket(bucketNameBytes)

		if index == nil || bucket == nil {
			return nil
		}

		// Seek past the end of this owner's key range (transfer IDs are at
		// most 8+255 bytes, so 512 bytes of 0xFF clears them), then walk
		// backwards collecting the newest n entries.
		seek := append(append([]byte{}, prefix...), bytes.Repeat([]byte{0xFF}, 512)...)
		c := index.Cursor()

		c.Seek(seek)

		for len(twids) < n {
			k, _ := c.Prev()
			if k == nil || !bytes.HasPrefix(k, prefix) {
				break
			}

			tidBytes := k[len(prefix):]
			v := bucket.Get(tidBytes)

			if v == nil {
				continue
			}

			twid, err := decodeTransfer(tidBytes, v)
			if err != nil {
				return err
			}

			twids = append(twids, twid)
		}

		return nil
	})
}

// indexTransfer records a persisted transfer under each of its owners.
func indexTransfer(tx *bolt.Tx, tid TransferID, t Transfer) error {
	bucket, err := tx.CreateBucketIfNotExists(ownerHistoryBucketNameBytes)
	if err != nil {
		return fmt.Errorf("create owner history bucket: %w", err)
	}

	for _, s := range t {
		if s.Owner == nil {
			continue
		}

		key := append(ownerIndexPrefix(s.Owner), tid.Serialise()...)

		if err := bucket.Put(key, []byte{1}); err != nil {
			return fmt.Errorf("put owner history entry: %w", err)
		}
	}

	return nil
}

// backfillOwnerIndex builds the owner history index for ledgers written
// before it existed. Index creation and filling share one transaction,
// so a crash either leaves no bucket (and the next open retries) or the
// complete index.
func (l *Ledger) backfillOwnerIndex() error {
	return l.db.Update(func(tx *bolt.Tx) error {
		if tx.Bucket(ownerHistoryBucketNameBytes) != nil {
			return nil
		}

		bucket := tx.Bucket(bucketNameBytes)
		if bucket == nil {
			return nil
		}

		if _, err := tx.CreateBucketIfNotExists(ownerHistoryBucketNameBytes); err != nil {
			return fmt.Errorf("create owner history bucket: %w", err)
		}

		return bucket.ForEach(func(k, v []byte) error {
			twid, err := decodeTransfer(k, v)
			if err != nil {
				return err
			}

			return indexTransfer(tx, twid.ID, twid.Transfer)
		})
	})
}
