package ledger

import (
	"encoding/json"
	"time"

	bolt "go.etcd.io/bbolt"
)

type (
	// A pruned ledger issues these batches in serial order to the current holders.
	// The new transfer history therefore needs no overrides for earlier resales.
	LimitedBatch struct {
		Holder User
		Count Quantity
	}

	LimitedSnapshot struct {
		Batches []LimitedBatch
		sale LimitedSale
		offers map[Quantity]Offer
		sales []resaleSample
	}
)

// RestoreLimitedMarkets completes a trusted ledger import after the ordered batches have been written.
func (l *Ledger) RestoreLimitedMarkets(snapshots map[uint32]LimitedSnapshot) error {
	l.mu.Lock()

	defer l.mu.Unlock()

	return l.db.Update(func(tx *bolt.Tx) error {
		b, err := tx.CreateBucketIfNotExists(salesBucket)
		if err != nil {
			return err
		}

		for id, snapshot := range snapshots {
			src := LimitedSource{
				Id: id,
			}
			if !l.state.isIssuedSource(src) || b.Get([]byte(src.String())) != nil {
				return ErrSaleChanged
			}

			data, err := json.Marshal(snapshot.sale)
			if err != nil {
				return err
			}

			if err := b.Put([]byte(src.String()), data); err != nil {
				return err
			}

			if len(snapshot.sales) > 0 {
				if err := saveSamples(tx, src, snapshot.sales); err != nil {
					return err
				}
			}

			if len(snapshot.offers) > 0 {
				m := market{
					Holders: make(map[Quantity]string),
					Offers: snapshot.offers,
				}

				if err := m.save(src)(tx); err != nil {
					return err
				}
			}
		}

		return nil
	})
}

func (l *Ledger) SnapshotLimited(src LimitedSource) (LimitedSnapshot, error) {
	l.mu.RLock()

	defer l.mu.RUnlock()

	sale, err := l.readSale(src)
	if err != nil {
		return {}, err
	}

	// The rebuilt transfers have new timestamps. Preserve the actual sell-out time.
	if l.state.manyOf(src, src.Create()) == 0 {
		sale.ClosedAt, err = l.closedAt(src, sale, time.Now().UnixMilli())
		if err != nil {
			return {}, err
		}
	}

	snapshot := LimitedSnapshot{
		sale: sale,
	}
	err = l.db.View(func(tx *bolt.Tx) error {
		m, err := readMarket(tx, src)
		if err != nil {
			return err
		}

		snapshot.offers = m.Offers

		snapshot.sales, err = readSamples(tx, src)
		if err != nil {
			return err
		}

		return m.eachRange(tx, src, func(holder User, r CopyRange) {
			count := r.Last - r.First + 1

			if n := len(snapshot.Batches); n > 0 && snapshot.Batches[n-1].Holder == holder {
				snapshot.Batches[n-1].Count += count

				return
			}

			snapshot.Batches = append(snapshot.Batches, LimitedBatch{
				Holder: holder,
				Count: count,
			})
		})
	})

	return snapshot, err
}
