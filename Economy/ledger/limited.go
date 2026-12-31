package ledger

import (
	"encoding/json"
	"errors"
	"time"

	bolt "go.etcd.io/bbolt"
)

type (
	// Enabled, Deadline and the resulting Revision are already stored in the sale.
	limitedEdit struct {
		Add Quantity
		ExpectedAvailable bool
	}

	LimitedSale struct {
		ClosedAt int64
		Enabled bool
		Deadline int64
		Revision uint64
		LastEdit string `json:",omitempty"`
		LastRequest *limitedEdit `json:",omitempty"`
	}

	LimitedListing struct {
		LimitedSale

		ID uint32
		Remaining Quantity
		Available bool
		BestPrice *Quantity // nil when no copies are listed, 0 for a free copy
	}
)

const maxCopies = 9_007_199_254_740_991

var (
	ErrSaleClosed = errors.New("limited sale closed")
	ErrLimitedOwned = errors.New("buyer already owns a copy of this limited asset")
	ErrEditUnverified = errors.New("legacy sale edit has no request details")
	ErrSaleChanged = errors.New("invalid or stale limited sale")
	salesBucket = []byte("limitedSales")
)

func (s LimitedSale) withoutEdit() LimitedSale {
	s.LastEdit = ""
	s.LastRequest = nil
	return s
}

func (e *Economy) CreateStaffLimited(u User, qty Quantity, sale LimitedSale) (LimitedSource, error) {
	if qty > maxCopies {
		return {}, ErrSaleChanged
	}

	sale = sale.withoutEdit()
	sale.ClosedAt = 0

	if !sale.Enabled {
		sale.ClosedAt = time.Now().UnixMilli()
	}

	sale.Revision = 1
	src, _, err := e.createLimitedSource(u, qty, 0, &sale)

	return src, err
}

func (s LimitedSale) Open(now int64) bool {
	return s.Enabled && (s.Deadline == 0 || now < s.Deadline)
}

// The revision check and the mint share a transaction, so retrying an edit cannot add copies twice.
func (s *LimitedSale) writer(src LimitedSource) func(*bolt.Tx) error {
	if s == nil {
		return nil
	}

	return func(tx *bolt.Tx) error {
		if s.Deadline != 0 && s.Deadline <= time.Now().UnixMilli() {
			return ErrSaleChanged
		}

		b, err := tx.CreateBucketIfNotExists(salesBucket)
		if err != nil {
			return err
		}

		data, err := json.Marshal(s)
		if err != nil {
			return err
		}

		return b.Put([]byte(src.String()), data)
	}
}

func loadSale(tx *bolt.Tx, src LimitedSource) (LimitedSale, error) {
	b := tx.Bucket(salesBucket)
	if b == nil || b.Get([]byte(src.String())) == nil {
		return {
			Enabled: true,
		}, nil
	}

	var s LimitedSale

	err := json.Unmarshal(b.Get([]byte(src.String())), &s)

	return s, err
}

func (e *Economy) LimitedListings() ([]LimitedListing, error) {
	l := e.ledger

	l.mu.RLock()

	defer l.mu.RUnlock()

	rows := []LimitedListing{}
	err := l.db.View(func(tx *bolt.Tx) error {
		now := time.Now().UnixMilli()

		for item, owners := range l.state.itemOwnersOne {
			src, ok := item.(LimitedSource)
			if !ok || len(*owners) == 0 {
				continue
			}

			sale, err := loadSale(tx, src)
			if err != nil {
				return err
			}

			left := l.state.manyOf(src, src.Create())
			listing := LimitedListing{
				LimitedSale: sale.withoutEdit(),
				ID: src.ID(),
				Remaining: left,
				Available: left > 0 && sale.Open(now),
			}

			if !listing.Available {
				listing.BestPrice, err = bestPrice(tx, src)
				if err != nil {
					return err
				}
			}

			rows = append(rows, listing)
		}

		return nil
	})

	return rows, err
}

// Older manual closures had no timestamp. Start their wait once on upgrade.
// Sold-out sources can still use their original final transfer time.
func (l *Ledger) backfillClosures() error {
	return l.db.Update(func(tx *bolt.Tx) error {
		b := tx.Bucket(salesBucket)
		if b == nil {
			return nil
		}

		now := time.Now().UnixMilli()

		for item := range l.state.itemOwnersOne {
			src, ok := item.(LimitedSource)
			if !ok || l.state.manyOf(src, src.Create()) == 0 {
				continue
			}

			sale, err := loadSale(tx, src)
			if err != nil {
				return err
			}

			if sale.Enabled || sale.ClosedAt != 0 {
				continue
			}

			sale.ClosedAt = now

			data, err := json.Marshal(sale)
			if err != nil {
				return err
			}

			if err := b.Put([]byte(src.String()), data); err != nil {
				return err
			}
		}

		return nil
	})
}

func (l *Ledger) readSale(src LimitedSource) (sale LimitedSale, err error) {
	err = l.db.View(func(tx *bolt.Tx) (readErr error) {
		sale, readErr = loadSale(tx, src)

		return
	})

	return sale, err
}

func mintCopies(src LimitedSource, qty Quantity) Transfer {
	return {
		{
			Items: {
				Many: {
					src.Create(): qty,
				},
			},
		},
		{
			Owner: src,
		},
	}
}

func (e *Economy) editLimited(src LimitedSource, add Quantity, sale LimitedSale, expectedAvailable *bool) error {
	l := e.ledger

	l.mu.Lock()

	defer l.mu.Unlock()

	if !l.state.isIssuedSource(src) || add > maxCopies {
		return ErrSaleChanged
	}

	old, err := l.readSale(src)
	if err != nil {
		return err
	}

	// Check the original request before looking at live availability, which may have changed since the commit.
	if expectedAvailable == nil {
		sale = sale.withoutEdit()
	} else {
		request := limitedEdit{Add: add, ExpectedAvailable: *expectedAvailable}
		if old.LastEdit == sale.LastEdit {
			// A pre-upgrade commit cannot be disproved. Keep any staged Site update pending.
			if old.LastRequest == nil {
				return ErrEditUnverified
			}
			if old.Revision != sale.Revision+1 || old.Enabled != sale.Enabled || old.Deadline != sale.Deadline || *old.LastRequest != request {
				return ErrSaleChanged
			}
			return nil
		}
		sale.LastRequest = &request
	}

	if old.Revision != sale.Revision {
		return ErrSaleChanged
	}

	// The last purchase and deadline expiry do not advance the settings revision.
	// Check the previous supply while holding the purchase lock, before minting.
	if expectedAvailable != nil {
		available := old.Open(time.Now().UnixMilli()) && l.state.manyOf(src, src.Create()) > 0
		if available != *expectedAvailable {
			return ErrSaleChanged
		}
	}

	if sale.Enabled && len(l.state.reserved(src.Id, "")) != 0 {
		return ErrTradeCopy
	}

	sale.Revision++

	var transfers []Transfer

	if add > 0 {
		total := add

		if owners := l.state.itemOwnersMany[src.Create()]; owners != nil {
			for _, qty := range *owners {
				if qty > maxCopies-total {
					return ErrSaleChanged
				}

				total += qty
			}
		}

		transfers = append(transfers, mintCopies(src, add))
	}

	if sale.Enabled && add == 0 && l.state.manyOf(src, src.Create()) == 0 {
		return ErrNoStock
	}

	sale.ClosedAt = 0

	if !sale.Enabled {
		now := time.Now().UnixMilli()

		sale.ClosedAt, err = l.closedAt(src, old, now)
		if err != nil {
			return err
		}

		if sale.ClosedAt == 0 {
			sale.ClosedAt = now
		}
	}

	_, err = l.commitBatchLocked(func(tx *bolt.Tx) error {
		if expectedAvailable != nil && *expectedAvailable && !old.Open(time.Now().UnixMilli()) {
			return ErrSaleChanged
		}

		if sale.Enabled {
			m, err := readMarket(tx, src)
			if err != nil {
				return err
			}

			if len(m.Offers) > 0 {
				clear(m.Offers)

				if err := m.save(src)(tx); err != nil {
					return err
				}
			}
		}

		return sale.writer(src)(tx)
	}, transfers...)

	return err
}

func (e *Economy) EditLimited(src LimitedSource, add Quantity, sale LimitedSale) error {
	return e.editLimited(src, add, sale, nil)
}

func (e *Economy) EditLimitedChecked(src LimitedSource, add Quantity, sale LimitedSale, expectedAvailable bool) error {
	if sale.LastEdit == "" {
		return ErrSaleChanged
	}

	return e.editLimited(src, add, sale, &expectedAvailable)
}
