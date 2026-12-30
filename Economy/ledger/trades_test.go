package ledger_test

import (
	"errors"
	"path/filepath"
	"slices"
	"testing"
	"testing/synctest"
	"time"

	. "Economy/ledger"
)

func TestCloseTradesForModeration(t *testing.T) {
	synctest.Test(t, func(t *testing.T) {
		path := filepath.Join(t.TempDir(), "moderation.db")
		l := openTestLedger(t, path)
		e := usualEconomy(l)
		a, b, c := User{"alice"}, User{"bob"}, User{"cara"}
		check := func(err error) {
			t.Helper()

			if err != nil {
				t.Fatal(err)
			}
		}
		src, err := e.CreateStaffLimited(c, 3, LimitedSale{
			Enabled: true,
		})

		check(err)

		for _, user := range []User{a, b, c} {
			_, _, err = e.BuyLimitedAsset(user, src, 0, 1)

			check(err)

			_, err = e.MintCurrency(user, 20)

			check(err)
		}

		time.Sleep(24 * time.Hour)

		offer := func(sender, recipient User, serial Quantity) {
			t.Helper()
			check(e.ChangeTrade(sender, TradeRequest{
				Action: "offer",
				Other: recipient.Id,
				Give: TradeSide{
					Currency: 5,
				},
				Receive: TradeSide{
					Copies: []TradeCopy{
						{
							Asset: src.Id,
							Serial: serial,
						},
					},
				},
			}))
		}

		offer(a, b, 2)

		cutoff := time.Now().UnixMilli()

		time.Sleep(time.Second)
		offer(b, c, 3)
		offer(c, a, 1)
		check(e.CloseTrades(b, cutoff))

		if e.AvailableCurrency(a) != 20 || e.AvailableCurrency(b) != 15 {
			t.Fatal("recovery must only close offers that predate the unban")
		}

		offer(a, b, 2)
		check(e.CloseTrades(b, 0))
		check(e.CloseTrades(b, 0))
		check(l.Close())

		e = usualEconomy(openTestLedger(t, path))

		if e.AvailableCurrency(a) != 20 || e.AvailableCurrency(b) != 20 || e.AvailableCurrency(c) != 15 {
			t.Fatal("only the unrelated trade should still reserve currency")
		}

		rows, err := e.Trades(b)

		check(err)

		if len(rows) != 3 {
			t.Fatal(rows)
		}

		for _, row := range rows {
			if row.Status != "closed" {
				t.Fatal(row)
			}

			for _, action := range []string{"accept", "counter"} {
				if err := e.ChangeTrade(User{row.Recipient}, TradeRequest{
					Action: action,
					ID: row.ID,
					Give: row.Receive,
					Receive: row.Give,
				}); !errors.Is(err, ErrTradeChanged) {
					t.Fatalf("closed offer allowed %s: %v", action, err)
				}
			}
		}

		check(e.ListCopy(src, b, 2, 1))
		check(e.ListCopy(src, c, 3, 1))

		if e.ListCopy(src, a, 1, 1) == nil {
			t.Fatal("unrelated trade lost its reservation")
		}
	})
}

func TestTrading(t *testing.T) {
	synctest.Test(t, func(t *testing.T) {
		path := filepath.Join(t.TempDir(), "trades.db")
		l := openTestLedger(t, path)
		e := usualEconomy(l)
		a, b, c := User{"alice"}, User{"bob"}, User{"cara"}
		check := func(err error) {
			t.Helper()

			if err != nil {
				t.Fatal(err)
			}
		}
		src, err := e.CreateStaffLimited(c, 3, LimitedSale{
			Enabled: true,
		})

		check(err)

		for _, u := range []User{a, b, c} {
			_, _, err = e.BuyLimitedAsset(u, src, 0, 1)

			check(err)

			_, err = e.MintCurrency(u, 20)

			check(err)
		}

		side := func(n Quantity) TradeSide {
			return TradeSide{
				Copies: []TradeCopy{
					{
						Asset: src.Id,
						Serial: n,
					},
				},
			}
		}
		offer := TradeRequest{
			Action: "offer",
			Other: b.Id,
			Give: side(1),
			Receive: side(2),
		}
		change := func(user User, r TradeRequest, want error) {
			t.Helper()

			if err := e.ChangeTrade(user, r); !errors.Is(err, want) {
				t.Fatalf("%s: got %v, want %v", r.Action, err, want)
			}
		}
		current := func(user User) Trade {
			t.Helper()

			rows, err := e.Trades(user)

			check(err)

			for _, v := range rows {
				if v.Status == "pending" {
					return v
				}
			}

			t.Fatal("missing pending offer")

			return Trade{}
		}

		change(a, offer, ErrTradeCopy)
		time.Sleep(24 * time.Hour)
		change(c, offer, ErrTradeCopy)

		offer.Give.Currency = 20

		change(a, offer, ErrTradeFunds)

		offer.Give.Currency = 8
		offer.Give.Copies = append(offer.Give.Copies, offer.Give.Copies[0])

		change(a, offer, ErrTradeCopy)

		offer.Give.Copies = offer.Give.Copies[:1]

		check(e.ListCopy(src, a, 1, 4))
		change(a, offer, ErrTradeCopy)

		page, err := e.Resellers(src, a)

		check(err)
		check(e.CancelResale(src, a, 1, page.Offers[0].ID))
		change(a, offer, nil)

		first := current(b)

		change(a, offer, ErrTradeCopy)
		change(c, TradeRequest{
			Action: "offer",
			Other: b.Id,
			Give: side(3),
			Receive: side(2),
		}, ErrTradeCopy)

		if e.AvailableCurrency(a) != 12 || e.AvailableCurrency(b) != 20 {
			t.Fatal("currency reservation")
		}

		check(e.ListCopy(src, c, 3, 12))

		page, err = e.Resellers(src, a)

		check(err)

		if e.BuyResale(src, a, 3, 12, page.Offers[0].ID) == nil {
			t.Fatal("spent committed funds")
		}

		check(l.Close())

		l = openTestLedger(t, path)
		e = usualEconomy(l)

		if e.ListCopy(src, b, 2, 1) == nil || e.AvailableCurrency(a) != 12 {
			t.Fatal("lost holds on restart")
		}

		accept := TradeRequest{
			Action: "accept",
			ID: first.ID,
		}

		change(a, accept, ErrTradeChanged)
		change(c, accept, ErrTradeChanged)
		change(a, TradeRequest{
			Action: "decline",
			ID: first.ID,
		}, ErrTradeChanged)

		counter := TradeRequest{
			Action: "counter",
			ID: first.ID,
			Give: side(2),
			Receive: side(1),
		}
		counter.Give.Currency = 21

		change(b, counter, ErrTradeFunds)

		if current(a).ID != first.ID {
			t.Fatal("invalid counter lost original")
		}

		counter.Give.Currency = 5
		counterID, err := e.ChangeTradeWithID(b, counter)

		check(err)
		change(b, accept, ErrTradeChanged)

		next := current(a)
		history, err := e.Trades(a)

		check(err)

		if counterID != next.ID || !slices.ContainsFunc(history, func(t Trade) bool {
			return t.ID == first.ID && t.CounterID == counterID && t.Status == "countered"
		}) {
			t.Fatal("counter did not link the original offer to its replacement")
		}

		if next.ID == first.ID || e.AvailableCurrency(a) != 20 || e.AvailableCurrency(b) != 15 {
			t.Fatal("counter did not replace commitments")
		}

		accept.ID = next.ID

		change(b, accept, ErrTradeChanged)

		results := make(chan error, 2)

		for range 2 {
			go func() {
				results <- e.ChangeTrade(a, accept)
			}()
		}

		if (<-results) == nil == ((<-results) == nil) {
			t.Fatal("must settle exactly once")
		}

		check(l.Close())

		e = usualEconomy(openTestLedger(t, path))

		change(a, accept, ErrTradeChanged)

		if e.Balance(a) != 25 || e.Balance(b) != 15 {
			t.Fatal("currency settlement")
		}

		for i, user := range []User{b, a} {
			p, err := e.Resellers(src, user)

			check(err)

			if n := Quantity(i + 1); !slices.Equal(p.Copies, []CopyRange{
				{
					First: n,
					Last: n,
				},
			}) {
				t.Fatalf("bad serials %+v", p)
			}
		}

		offer.Give = side(2)
		offer.Receive = TradeSide{
			Currency: 15,
		}

		change(a, offer, nil)

		last := current(b)

		change(b, TradeRequest{
			Action: "accept",
			ID: last.ID,
		}, ErrTradeFunds)
		change(b, TradeRequest{
			Action: "decline",
			ID: last.ID,
		}, nil)

		offer.Receive.Currency = 4

		change(a, offer, nil)

		last = current(b)

		time.Sleep(48 * time.Hour)
		change(b, TradeRequest{
			Action: "accept",
			ID: last.ID,
		}, ErrTradeChanged)
		check(e.ListCopy(src, a, 2, 0))
	})
}

func TestTradingAfterEarlySellout(t *testing.T) {
	synctest.Test(t, func(t *testing.T) {
		l := openTestLedger(t, filepath.Join(t.TempDir(), "deadline.db"))
		e := usualEconomy(l)
		alice, bob := User{"alice"}, User{"bob"}
		deadline := time.Now().Add(48 * time.Hour)
		src, err := e.CreateStaffLimited(User{"staff"}, 2, LimitedSale{
			Enabled: true,
			Deadline: deadline.UnixMilli(),
		})

		if err != nil {
			t.Fatal(err)
		}

		for _, buyer := range []User{alice, bob} {
			if _, _, err := e.BuyLimitedAsset(buyer, src, 0, 1); err != nil {
				t.Fatal(err)
			}
		}

		offer := TradeRequest{
			Action: "offer",
			Other: bob.Id,
			Give: TradeSide{
				Copies: []TradeCopy{
					{
						Asset: src.Id,
						Serial: 1,
					},
				},
			},
			Receive: TradeSide{
				Copies: []TradeCopy{
					{
						Asset: src.Id,
						Serial: 2,
					},
				},
			},
		}
		checkLocked := func() {
			t.Helper()

			mine, err := e.TradeInventory(alice, alice, "")
			if err != nil || len(mine) != 1 || len(mine[0].Owned) == 0 || len(mine[0].Copies) != 0 {
				t.Fatalf("expected a disabled owned copy, got %+v, %v", mine, err)
			}

			theirs, err := e.TradeInventory(alice, bob, "")
			if err != nil || len(theirs) != 0 {
				t.Fatalf("locked copy in partner inventory: %+v, %v", theirs, err)
			}

			if err := e.ChangeTrade(alice, offer); !errors.Is(err, ErrTradeCopy) {
				t.Fatalf("expected locked offer, got %v", err)
			}
		}

		time.Sleep(24 * time.Hour)

		if page, err := e.Resellers(src, alice); err != nil || !page.CanSell {
			t.Fatalf("early sellout should still allow resales: %+v, %v", page, err)
		}

		checkLocked()
		time.Sleep(time.Until(deadline.Add(24*time.Hour - time.Millisecond)))
		checkLocked()
		time.Sleep(time.Millisecond)

		if err := e.ChangeTrade(alice, offer); err != nil {
			t.Fatalf("expected trade to open exactly 24 hours after deadline: %v", err)
		}
	})
}
