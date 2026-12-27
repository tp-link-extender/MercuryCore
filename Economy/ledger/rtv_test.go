package ledger

import (
	"path/filepath"
	"testing"
	"testing/synctest"
	"time"

	bolt "go.etcd.io/bbolt"
)

func TestRealisticTradeValue(t *testing.T) {
	now := uint64(halfLife)
	for _, test := range []struct {
		name          string
		price, supply Quantity
		sales         []resaleSample
		want          Quantity
	}{
		{"scarce", 100, 5, nil, 145},
		{"common", 100, 50, nil, 114},
		{"free single copy", 0, 1, nil, 10},
		{"free scarce", 0, 5, nil, 4},
		{"free twenty copies", 0, 20, nil, 2},
		{"free common", 0, 50, nil, 1},
		{"free large supply", 0, 1000000, nil, 1},
		{"low resale cannot undercut floor", 0, 20, []resaleSample{{At: now, Price: 1}}, 2},
		{"floor only applies to free items", 1, 1, nil, 2},
		{"paid resale of free item", 0, 5, []resaleSample{{At: now, Price: 100}}, 25},
		{"recent", 100, 4, []resaleSample{{At: now, Price: 300}}, 188},
		{"90 days ago", 100, 4, []resaleSample{{Price: 300}}, 171},
		{"single spike", 100, 4, []resaleSample{{At: now, Price: 999999999}}, 225},
		{"median cap", 100, 4, []resaleSample{{At: now, Price: 100}, {At: now, Price: 120}, {At: now, Price: 999999999}}, 172},
	} {
		if got := realisticTradeValue(test.price, test.supply, test.sales, now); got != test.want {
			t.Errorf("%s: got %d, want %d", test.name, got, test.want)
		}
	}
}

func TestTradeValueHistory(t *testing.T) {
	synctest.Test(t, func(t *testing.T) {
		check := func(err error) {
			t.Helper()
			if err != nil {
				t.Fatal(err)
			}
		}
		path := filepath.Join(t.TempDir(), "rtv.db")
		l, err := NewLedger(path)
		check(err)
		defer func() { l.Close() }()
		e := NewEconomy(l, 0, 0, 0, 0, 0, 0, time.Hour)
		a, b, c := User{"alice"}, User{"bob"}, User{"cara"}
		src, err := e.CreateStaffLimited(c, 4, LimitedSale{Enabled: true})
		check(err)
		_, err = e.Purchase(a, src, 0, 1, "initial")
		check(err)
		check(e.EditLimited(src, 0, LimitedSale{Revision: 1}))
		time.Sleep(24 * time.Hour)
		value := func(want Quantity) {
			t.Helper()
			got, err := e.TradeValues([]TradeValueRequest{{src.Id, 100}})
			check(err)
			if len(got) != 1 || got[0] != (TradeValue{src.Id, want}) {
				t.Fatalf("got %+v, want %d", got, want)
			}
		}
		list := func(seller User, price Quantity) string {
			t.Helper()
			check(e.ListCopy(src, seller, 1, price))
			page, err := e.Resellers(src, seller)
			check(err)
			return page.Offers[0].ID
		}
		id := list(a, 999999999)
		value(150)
		check(e.CancelResale(src, a, 1, id))
		id = list(a, 350)
		if e.BuyResale(src, b, 1, 350, id) == nil {
			t.Fatal("unfunded purchase succeeded")
		}
		value(150)
		_, err = e.MintCurrency(b, 350)
		check(err)
		check(e.BuyResale(src, b, 1, 350, id))
		check(e.BuyResale(src, b, 1, 350, id))
		value(200)
		time.Sleep(time.Millisecond)
		check(e.BuyResale(src, a, 1, 250, list(b, 250)))
		check(e.BuyResale(src, c, 1, 0, list(a, 0)))
		value(175)
		// Simulate upgrading a ledger containing only legacy purchase receipts.
		check(l.db.Update(func(tx *bolt.Tx) error { return tx.DeleteBucket(resaleHistoryBucket) }))
		check(l.Close())
		l, err = NewLedger(path)
		check(err)
		e = NewEconomy(l, 0, 0, 0, 0, 0, 0, time.Hour)
		value(175)
		check(e.EditLimited(src, 21, LimitedSale{Revision: 2}))
		value(153)
	})
}
