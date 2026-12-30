package ledger

import (
	"bytes"
	"time"

	bolt "go.etcd.io/bbolt"
)

type Wardrobe struct {
	Assets   []uint32
	Limited  []uint32
	Packages map[uint32][]uint32
	Bought   map[uint32]uint64
}

// Purchase receipts include original purchases and resales, even at zero price. Trades and grants have no receipt.
// Only the requested buyer's key range is read. The receipt stores the source, price, quantity and transfer ID.
func purchaseDates(tx *bolt.Tx, buyer User, dates map[uint32]uint64) error {
	bucket := tx.Bucket(purchaseBucketNameBytes)
	if bucket == nil {
		return nil
	}

	prefix := ownerIndexPrefix(buyer)
	c := bucket.Cursor()
	for key, value := c.Seek(prefix); bytes.HasPrefix(key, prefix); key, value = c.Next() {
		reader := bytes.NewReader(value)
		item, err := DeserialiseItem(reader)
		if err != nil {
			return err
		}
		source, ok := item.(Source)
		if !ok {
			continue
		}
		for range 2 {
			if _, err := DeserialiseUint64(reader); err != nil {
				return err
			}
		}
		tid, err := DeserialiseTransferID(value[len(value)-reader.Len():])
		if err != nil {
			return err
		}
		dates[source.ID()] = max(dates[source.ID()], tid.timestamp/uint64(time.Millisecond))
	}
	return nil
}

func (l *Ledger) wardrobeItems(user User) Wardrobe {
	l.mu.RLock()
	defer l.mu.RUnlock()

	result := Wardrobe{Assets: []uint32{}, Limited: []uint32{}, Packages: make(map[uint32][]uint32), Bought: make(map[uint32]uint64)}
	inventory := l.state.ownerItems[user]
	if inventory == nil {
		return result
	}
	for item := range inventory.One {
		switch asset := item.(type) {
		case UnlimitedAsset:
			result.Assets = append(result.Assets, asset.Id)
		case Package:
			result.Assets = append(result.Assets, asset.Id)
			parts := []uint32{}
			for part := range l.state.packageContents(PackageSource{asset.Id}) {
				if child, ok := part.(UnlimitedAsset); ok {
					parts = append(parts, child.Id)
				}
			}
			result.Packages[asset.Id] = parts
		}
	}
	for item, quantity := range inventory.Many {
		if asset, ok := item.(LimitedAsset); ok && quantity > 0 {
			result.Limited = append(result.Limited, asset.Id)
		}
	}
	return result
}

// Wardrobe reads the inventory and package contents together. The buyer's receipts can be scanned without holding up transfers.
func (e *Economy) Wardrobe(user User) (Wardrobe, error) {
	result := e.ledger.wardrobeItems(user)
	if len(result.Assets) == 0 && len(result.Limited) == 0 {
		return result, nil
	}
	err := e.ledger.db.View(func(tx *bolt.Tx) error {
		return purchaseDates(tx, user, result.Bought)
	})
	return result, err
}
