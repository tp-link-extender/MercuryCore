package ledger

import (
	"bytes"
	"cmp"
	"encoding/json"
	"errors"
	"slices"
	"time"

	bolt "go.etcd.io/bbolt"
)

type (
	CopyRange struct {
		First, Last Quantity
	}

	Offer struct {
		ID string
		Serial, Price Quantity
		Seller string
	}

	ResalePage struct {
		Reserved []Quantity
		Sale LimitedListing
		Sold Quantity
		Copies []CopyRange
		Offers []Offer
		OpensAt int64
		CanSell bool
	}

	// The source history assigns consecutive numbers in purchase order, including for existing sales.
	// Only subsequent ownership changes and current listings need separate storage.
	market struct {
		Holders map[Quantity]string
		Offers map[Quantity]Offer
	}
)

const resaleWait = int64(24 * time.Hour / time.Millisecond)

var (
	ErrResaleLocked = errors.New("resales require 24 hours offsale")
	ErrListingChanged = errors.New("copy or listing unavailable")
	marketBucket = []byte("limitedResales")
)

func (l *Ledger) closedAt(src LimitedSource, sale LimitedSale, now int64) (int64, error) {
	if sale.ClosedAt > 0 {
		return sale.ClosedAt, nil
	}

	if l.state.manyOf(src, src.Create()) == 0 {
		// A later deadline must not delay resale of a sold-out issue.
		history, err := l.TransferHistoryOwner(1, src)
		if err != nil {
			return 0, err
		}

		if len(history) > 0 {
			return int64(history[0].ID.timestamp) / int64(time.Millisecond), nil
		}
	}

	if sale.Enabled && sale.Deadline > 0 && now >= sale.Deadline {
		return sale.Deadline, nil
	}

	return 0, nil
}

// Walk serials in issue order, splitting older batch purchases only where a copy has changed hands.
func (m market) eachRange(tx *bolt.Tx, src LimitedSource, visit func(User, CopyRange)) error {
	changed := make([]Quantity, 0, len(m.Holders))

	for serial := range m.Holders {
		changed = append(changed, serial)
	}

	slices.Sort(changed)

	prefix := ownerIndexPrefix(src)
	index := tx.Bucket(ownerHistoryBucketNameBytes)
	transfers := tx.Bucket(bucketNameBytes)

	if index == nil || transfers == nil {
		return ErrListingChanged
	}

	c := index.Cursor()

	var last Quantity

	for k, _ := c.Seek(prefix); bytes.HasPrefix(k, prefix); k, _ = c.Next() {
		id := k[len(prefix):]

		row, err := decodeTransfer(id, transfers.Get(id))
		if err != nil {
			return err
		}

		for i, send := range row.Transfer {
			if send.Owner != src {
				continue
			}

			count := send.Items.Many[src.Create()]
			if count == 0 {
				continue
			}

			first := last + 1
			last += count
			original, ok := row.Transfer[1-i].Owner.(User)

			if !ok {
				return ErrListingChanged
			}

			for len(changed) > 0 && changed[0] <= last {
				n := changed[0]
				changed = changed[1:]

				if first < n {
					visit(original, {
						First: first,
						Last: n - 1,
					})
				}

				visit({m.Holders[n]}, {
					First: n,
					Last: n,
				})

				first = n + 1
			}

			if first <= last {
				visit(original, {
					First: first,
					Last: last,
				})
			}
		}
	}

	if len(changed) != 0 {
		return ErrListingChanged
	}

	return nil
}

func (m market) ownedRanges(tx *bolt.Tx, src LimitedSource, user User) ([]CopyRange, error) {
	ranges := []CopyRange{}
	err := m.eachRange(tx, src, func(holder User, r CopyRange) {
		if holder == user {
			ranges = append(ranges, r)
		}
	})

	return ranges, err
}

func (m market) save(src LimitedSource) func(*bolt.Tx) error {
	return func(tx *bolt.Tx) error {
		b, err := tx.CreateBucketIfNotExists(marketBucket)
		if err != nil {
			return err
		}

		data, err := json.Marshal(m)
		if err != nil {
			return err
		}

		return b.Put(ownerIndexPrefix(src), data)
	}
}

func readMarket(tx *bolt.Tx, src LimitedSource) (market, error) {
	m := market{
		Holders: make(map[Quantity]string),
		Offers: make(map[Quantity]Offer),
	}

	if b := tx.Bucket(marketBucket); b != nil {
		if data := b.Get(ownerIndexPrefix(src)); data != nil {
			err := json.Unmarshal(data, &m)

			return m, err
		}
	}

	return m, nil
}

func (e *Economy) CancelResale(src LimitedSource, seller User, serial Quantity, id string) error {
	l := e.ledger

	l.mu.Lock()

	defer l.mu.Unlock()

	return l.db.Update(func(tx *bolt.Tx) error {
		m, err := readMarket(tx, src)
		if err != nil {
			return err
		}

		if o, ok := m.Offers[serial]; !ok || o.Seller != seller.Id || o.ID != id {
			return ErrListingChanged
		}

		delete(m.Offers, serial)

		return m.save(src)(tx)
	})
}

// Inventory includes every owned serial, even while listed for resale or reserved in a trade.
func (e *Economy) InventoryCopies(user User, ids []uint32) (map[uint32][]CopyRange, error) {
	l := e.ledger

	l.mu.RLock()

	defer l.mu.RUnlock()

	copies := make(map[uint32][]CopyRange)
	err := l.db.View(func(tx *bolt.Tx) error {
		for _, id := range ids {
			src := LimitedSource{
				Id: id,
			}
			if _, seen := copies[id]; seen || l.state.manyOf(user, src.Create()) == 0 {
				continue
			}

			m, err := readMarket(tx, src)
			if err != nil {
				return err
			}

			copies[id], err = m.ownedRanges(tx, src, user)
			if err != nil {
				return err
			}
		}

		return nil
	})

	return copies, err
}

func (l *Ledger) resalePage(src LimitedSource, user User) (ResalePage, market, error) {
	var m market

	page := ResalePage{
		Offers: {},
	}

	if !l.state.isIssuedSource(src) {
		return page, m, ErrListingChanged
	}

	sale, err := l.readSale(src)
	if err != nil {
		return page, m, err
	}

	now := time.Now().UnixMilli()

	closed, err := l.closedAt(src, sale, now)
	if err != nil {
		return page, m, err
	}

	left := l.state.manyOf(src, src.Create())
	sale.LastEdit = ""
	page.Sale = LimitedListing{
		LimitedSale: sale,
		ID: src.ID(),
		Remaining: left,
		Available: left > 0 && sale.Open(now),
	}

	if owners := l.state.itemOwnersMany[src.Create()]; owners != nil {
		for owner, qty := range *owners {
			if owner != src {
				page.Sold += qty
			}
		}
	}

	if closed != 0 {
		page.OpensAt = closed + resaleWait
		page.CanSell = now >= page.OpensAt
	}

	err = l.db.View(func(tx *bolt.Tx) error {
		var err error

		m, err = readMarket(tx, src)
		if err != nil {
			return err
		}

		page.Copies = []CopyRange{}

		if l.state.manyOf(user, src.Create()) > 0 {
			page.Copies, err = m.ownedRanges(tx, src, user)
		}

		return err
	})
	if err != nil {
		return page, m, err
	}

	if page.CanSell {
		for _, o := range m.Offers {
			page.Offers = append(page.Offers, o)
		}

		slices.SortFunc(page.Offers, func(a, b Offer) int {
			if a.Price != b.Price {
				return cmp.Compare(a.Price, b.Price)
			}

			return cmp.Compare(a.Serial, b.Serial)
		})
	}

	if len(page.Offers) > 0 {
		page.Sale.BestPrice = &page.Offers[0].Price
	}

	return page, m, nil
}

// An offer ID can settle only once, even if the same copy is later relisted at the same price.
func (e *Economy) BuyResale(src LimitedSource, buyer User, serial, price Quantity, id string) error {
	l := e.ledger

	l.mu.Lock()

	defer l.mu.Unlock()

	p := newPurchase(buyer, src, price, serial, "resale:"+id)

	if _, found, err := p.find(l.db); err != nil || found {
		return err
	}

	page, m, err := l.resalePage(src, buyer)
	if err != nil {
		return err
	}

	if !page.CanSell {
		return ErrResaleLocked
	}

	o, ok := m.Offers[serial]
	if !ok || o.ID != id || o.Price != price || o.Seller == buyer.Id {
		return ErrListingChanged
	}

	seller := User{o.Seller}
	t := Transfer{
		{
			Owner: buyer,
			Items: {
				Many: currencyItems(e.defaultCurrency, price),
			},
		},
		{
			Owner: seller,
			Items: {
				Many: {
					src.Create(): 1,
				},
			},
		},
	}

	delete(m.Offers, serial)

	m.Holders[serial] = buyer.Id
	tid := l.nextTransferID()
	p.onRecord = func(tx *bolt.Tx) error {
		if err := m.save(src)(tx); err != nil {
			return err
		}

		return recordResale(tx, src, buyer, seller, price, tid)
	}

	return l.applyLocked(tid, t, p)
}

func (e *Economy) ListCopy(src LimitedSource, seller User, serial, price Quantity) error {
	l := e.ledger

	l.mu.Lock()

	defer l.mu.Unlock()

	page, m, err := l.resalePage(src, seller)
	if err != nil {
		return err
	}

	if !page.CanSell {
		return ErrResaleLocked
	}

	if price > 999_999_999 || serial == 0 || l.state.manyOf(seller, src.Create()) == 0 {
		return ErrListingChanged
	}

	if _, exists := m.Offers[serial]; exists || l.state.reserved(src.Id, "")[serial] {
		return ErrListingChanged
	}

	for _, r := range page.Copies {
		if serial >= r.First && serial <= r.Last {
			m.Offers[serial] = {
				ID: RandStringId(),
				Serial: serial,
				Price: price,
				Seller: seller.Id,
			}

			return l.db.Update(m.save(src))
		}
	}

	return ErrListingChanged
}

func (e *Economy) Resellers(src LimitedSource, user User) (ResalePage, error) {
	l := e.ledger

	l.mu.RLock()

	defer l.mu.RUnlock()

	page, _, err := l.resalePage(src, user)
	page.Reserved = {}

	for n := range l.state.reserved(src.Id, "") {
		if slices.ContainsFunc(page.Copies, func(r CopyRange) bool {
			return n >= r.First && n <= r.Last
		}) {
			page.Reserved = append(page.Reserved, n)
		}
	}

	return page, err
}

func bestPrice(tx *bolt.Tx, src LimitedSource) (*Quantity, error) {
	m, err := readMarket(tx, src)

	var price *Quantity

	for _, offer := range m.Offers {
		if price == nil || offer.Price < *price {
			price = new(offer.Price)
		}

		if offer.Price == 0 {
			break
		}
	}

	return price, err
}
