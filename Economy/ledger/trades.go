package ledger

import (
	"cmp"
	"encoding/json"
	"errors"
	"slices"
	"sort"
	"time"

	bolt "go.etcd.io/bbolt"
)

type (
	TradeCopy struct {
		Asset uint32
		Serial Quantity
	}

	TradeSide struct {
		Copies []TradeCopy
		Currency Quantity
	}

	Trade struct {
		ID, Sender, Recipient, Status string
		CounterID string `json:",omitempty"`
		Created, Expires int64
		Give, Receive TradeSide
	}

	TradeRequest struct {
		Action, ID, Other string
		Give, Receive TradeSide
	}

	TradeStock struct {
		Asset uint32
		Copies []CopyRange
		Owned []CopyRange `json:",omitempty"`
	}
)

const tradeLifetime = int64(48 * time.Hour / time.Millisecond)

var (
	tradeBucket = []byte("trades")
	ErrTradeChanged = errors.New("trade is unavailable or has changed")
	ErrTradeFunds = errors.New("not enough available currency for trade")
	ErrTradeCopy = errors.New("limited copy is not available for trade")
)

func (t Trade) pending(now int64) bool {
	return t.Status == "pending" && now < t.Expires
}

func (l *Ledger) readTrades(user string) ([]Trade, error) {
	trades := []Trade{}
	now := time.Now().UnixMilli()
	err := l.db.View(func(tx *bolt.Tx) error {
		b := tx.Bucket(tradeBucket)
		if b == nil {
			return nil
		}

		return b.ForEach(func(_, v []byte) error {
			var t Trade

			if err := json.Unmarshal(v, &t); err != nil {
				return err
			}

			if user != "" && user != t.Sender && user != t.Recipient {
				return nil
			}

			if t.Status == "pending" && !t.pending(now) {
				t.Status = "expired"
			}

			trades = append(trades, t)

			return nil
		})
	})

	slices.SortFunc(trades, func(a, b Trade) int {
		return cmp.Compare(b.Created, a.Created)
	})

	return trades, err
}

func (e *Economy) Trades(user User) ([]Trade, error) {
	if user.Id == "" {
		return nil, ErrTradeChanged
	}

	e.ledger.mu.RLock()

	defer e.ledger.mu.RUnlock()

	return e.ledger.readTrades(user.Id)
}

// SnapshotTrades and RestoreTrades keep the signed offers across an offline ledger rebuild.
func (l *Ledger) SnapshotTrades() ([]Trade, error) {
	l.mu.RLock()

	defer l.mu.RUnlock()

	return l.readTrades("")
}

func (l *Ledger) loadPending() error {
	trades, err := l.readTrades("")
	if err != nil {
		return err
	}

	for _, t := range trades {
		if t.Status == "pending" {
			l.state.pending[t.ID] = t
		}
	}

	return nil
}

func (s *State) reserved(asset uint32, except string) map[Quantity]bool {
	locked := make(map[Quantity]bool)
	now := time.Now().UnixMilli()

	for id, t := range s.pending {
		if id == except || !t.pending(now) {
			continue
		}

		for _, side := range []TradeSide{t.Give, t.Receive} {
			for _, item := range side.Copies {
				if item.Asset == asset {
					locked[item.Serial] = true
				}
			}
		}
	}

	return locked
}

// The sender has committed their currency. A request alone cannot freeze the recipient's funds.
func (s *State) spendable(user User, except string) Quantity {
	now := time.Now().UnixMilli()
	left := s.manyOf(user, Currency{})

	for id, t := range s.pending {
		if id != except && t.Sender == user.Id && t.pending(now) {
			left -= min(left, t.Give.Currency)
		}
	}

	return left
}

func (e *Economy) AvailableCurrency(user User) Quantity {
	e.ledger.mu.RLock()

	defer e.ledger.mu.RUnlock()

	return e.ledger.state.spendable(user, "")
}

func (t Trade) save(tx *bolt.Tx) error {
	b, err := tx.CreateBucketIfNotExists(tradeBucket)
	if err != nil {
		return err
	}

	data, err := json.Marshal(t)
	if err != nil {
		return err
	}

	return b.Put([]byte(t.ID), data)
}

// CloseTrades releases both sides of every pending offer involving the user.
// A non-zero cutoff limits recovery after an unban to offers that existed when the ban began.
func (e *Economy) CloseTrades(user User, through int64) error {
	if user.Id == "" || through < 0 {
		return ErrTradeChanged
	}

	l := e.ledger

	l.mu.Lock()

	defer l.mu.Unlock()

	now := time.Now().UnixMilli()

	var closed []Trade

	for _, t := range l.state.pending {
		if t.Sender != user.Id && t.Recipient != user.Id {
			continue
		}

		if !t.pending(now) || through != 0 && t.Created > through {
			continue
		}

		t.Status = "closed"
		closed = append(closed, t)
	}

	if len(closed) == 0 {
		return nil
	}

	if err := l.db.Update(func(tx *bolt.Tx) error {
		for _, t := range closed {
			if err := t.save(tx); err != nil {
				return err
			}
		}

		return nil
	}); err != nil {
		return err
	}

	for _, t := range closed {
		delete(l.state.pending, t.ID)
	}

	return nil
}

func (l *Ledger) RestoreTrades(trades []Trade) error {
	l.mu.Lock()

	defer l.mu.Unlock()

	if err := l.db.Update(func(tx *bolt.Tx) error {
		if tx.Bucket(tradeBucket) != nil {
			return ErrTradeChanged
		}

		for _, t := range trades {
			if err := t.save(tx); err != nil {
				return err
			}
		}

		return nil
	}); err != nil {
		return err
	}

	return l.loadPending()
}

// Both signatures refer to the same immutable offer. A counter is a new offer with a new ID.
func (l *Ledger) settleTrade(t Trade, tf Transfer) error {
	t.Status = "completed"
	save := func(tx *bolt.Tx) error {
		markets := make(map[LimitedSource]market)

		for i, side := range []TradeSide{t.Give, t.Receive} {
			for _, item := range side.Copies {
				src := LimitedSource{item.Asset}
				m, ok := markets[src]

				if !ok {
					var err error

					m, err = readMarket(tx, src)
					if err != nil {
						return err
					}

					markets[src] = m
				}

				m.Holders[item.Serial] = tf[1-i].Owner.(User).Id
			}
		}

		for src, m := range markets {
			if err := m.save(src)(tx); err != nil {
				return err
			}
		}

		return t.save(tx)
	}

	// Release this reservation only inside the write lock. Restore it on any validation or disk failure.
	delete(l.state.pending, t.ID)

	if _, err := l.commitBatchLocked(save, tf); err != nil {
		t.Status = "pending"
		l.state.pending[t.ID] = t

		return err
	}

	return nil
}

// Keep large legacy batches compressed even when individual serials are listed or reserved.
func availableRanges(ranges []CopyRange, locked map[Quantity]bool) []CopyRange {
	blocked := make([]Quantity, 0, len(locked))

	for n := range locked {
		blocked = append(blocked, n)
	}

	slices.Sort(blocked)

	out := []CopyRange{}

	for _, r := range ranges {
		for len(blocked) > 0 && blocked[0] <= r.Last {
			n := blocked[0]
			blocked = blocked[1:]

			if n < r.First {
				continue
			}

			if r.First < n {
				out = append(out, CopyRange{r.First, n - 1})
			}

			r.First = n + 1
		}

		if r.First <= r.Last {
			out = append(out, r)
		}
	}

	return out
}

func (l *Ledger) tradeCopies(user User, asset uint32, except string) (TradeStock, error) {
	page, m, err := l.resalePage({asset}, user)
	stock := TradeStock{
		Asset: asset,
		Copies: {},
		Owned: page.Copies,
	}

	if err != nil || !page.CanSell {
		return stock, err
	}

	// An early sellout or manual closure can open resales before the scheduled trade window.
	if deadline := page.Sale.Deadline; deadline > 0 && deadline > time.Now().Add(-24*time.Hour).UnixMilli() {
		return stock, nil
	}

	locked := l.state.reserved(asset, except)

	for serial := range m.Offers {
		locked[serial] = true
	}

	stock.Copies = availableRanges(page.Copies, locked)

	return stock, nil
}

func (e *Economy) TradeInventory(actor, owner User, counter string) ([]TradeStock, error) {
	l := e.ledger

	l.mu.RLock()

	defer l.mu.RUnlock()

	if counter != "" {
		if t := l.state.pending[counter]; !t.pending(time.Now().UnixMilli()) || t.Recipient != actor.Id || owner != actor && owner.Id != t.Sender {
			return nil, ErrTradeChanged
		}
	}

	stock := []TradeStock{}

	for item := range l.state.snapshotInventory(owner).Many {
		asset, ok := item.(LimitedAsset)
		if !ok {
			continue
		}

		row, err := l.tradeCopies(owner, asset.Id, counter)
		if err != nil {
			return nil, err
		}

		// Only the owner's picker displays unavailable serials.
		if owner != actor {
			row.Owned = nil
		}

		if len(row.Copies) != 0 || len(row.Owned) != 0 {
			stock = append(stock, row)
		}
	}

	slices.SortFunc(stock, func(a, b TradeStock) int {
		return cmp.Compare(a.Asset, b.Asset)
	})

	return stock, nil
}

func (l *Ledger) validateTrade(t Trade, except string) (Transfer, error) {
	var tf Transfer

	seen := make(map[TradeCopy]bool)

	for i, side := range []TradeSide{t.Give, t.Receive} {
		user := User{t.Sender}

		if i == 1 {
			user = User{t.Recipient}
		}

		if len(side.Copies) == 0 && side.Currency == 0 || side.Currency > 999_999_999 {
			return tf, ErrTradeChanged
		}

		items := make(ItemsMany)

		if side.Currency > 0 {
			if (i == 0 || t.ID == except) && side.Currency >= l.state.spendable(user, except) {
				return tf, ErrTradeFunds
			}

			items[Currency{}] = side.Currency
		}

		// Read each asset's serial history once per holder, even for a large batch of copies.
		available := make(map[uint32][]CopyRange)

		for _, item := range side.Copies {
			if seen[item] || item.Serial == 0 {
				return tf, ErrTradeCopy
			}

			seen[item] = true
			ranges, ok := available[item.Asset]

			if !ok {
				row, err := l.tradeCopies(user, item.Asset, except)
				if err != nil {
					return tf, ErrTradeCopy
				}

				ranges = row.Copies
				available[item.Asset] = ranges
			}

			if index := sort.Search(len(ranges), func(i int) bool {
				return ranges[i].Last >= item.Serial
			}); index == len(ranges) || ranges[index].First > item.Serial {
				return tf, ErrTradeCopy
			}

			items[LimitedAsset{item.Asset}]++
		}

		tf[i] = {
			Owner: user,
			Items: {
				Many: items,
			},
		}
	}

	if len(seen) == 0 {
		return tf, ErrTradeChanged
	}

	return tf, nil
}

// ChangeTradeWithID returns the new offer's ID for counters, so links can follow the actual offer.
func (e *Economy) ChangeTradeWithID(actor User, req TradeRequest) (string, error) {
	l := e.ledger

	l.mu.Lock()

	defer l.mu.Unlock()

	now := time.Now().UnixMilli()

	for id, t := range l.state.pending {
		if !t.pending(now) {
			delete(l.state.pending, id)
		}
	}

	previous := l.state.pending[req.ID]

	if actor.Id == "" || len(actor.Id) > MaxStringIDBytes {
		return "", ErrTradeChanged
	}

	if req.Action != "offer" && (previous.Recipient != actor.Id || !previous.pending(now)) {
		return "", ErrTradeChanged
	}

	switch req.Action {
	case "decline":
		previous.Status = "declined"

		if err := l.db.Update(previous.save); err != nil {
			return "", err
		}

		delete(l.state.pending, req.ID)

		return req.ID, nil
	case "accept":
		tf, err := l.validateTrade(previous, req.ID)
		if err != nil {
			return "", err
		}

		if err := l.settleTrade(previous, tf); err != nil {
			return "", err
		}

		return req.ID, nil
	case "counter":
		req.Other = previous.Sender
		previous.Status = "countered"
	case "offer":
		if req.ID != "" || req.Other == "" || len(req.Other) > MaxStringIDBytes || req.Other == actor.Id {
			return "", ErrTradeChanged
		}
	default:
		return "", ErrTradeChanged
	}

	t := Trade{
		ID: RandStringId(),
		Sender: actor.Id,
		Recipient: req.Other,
		Created: now,
		Expires: now + tradeLifetime,
		Status: "pending",
		Give: req.Give,
		Receive: req.Receive,
	}
	t.Give.Copies = append([]TradeCopy{}, t.Give.Copies...)
	t.Receive.Copies = append([]TradeCopy{}, t.Receive.Copies...)

	if _, err := l.validateTrade(t, req.ID); err != nil {
		return "", err
	}

	err := l.db.Update(func(tx *bolt.Tx) error {
		if req.Action == "counter" {
			previous.CounterID = t.ID

			if err := previous.save(tx); err != nil {
				return err
			}
		}

		return t.save(tx)
	})
	if err != nil {
		return "", err
	}

	delete(l.state.pending, req.ID)

	l.state.pending[t.ID] = t

	return t.ID, nil
}

func (e *Economy) ChangeTrade(actor User, req TradeRequest) error {
	_, err := e.ChangeTradeWithID(actor, req)

	return err
}
