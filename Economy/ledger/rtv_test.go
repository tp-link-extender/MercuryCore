package ledger

import (
	"path/filepath"
	"testing"
	"testing/synctest"
	"time"

	bolt "go.etcd.io/bbolt"
)

func TestRealisticTradeValue(t *testing.T) {
	const now uint64 = uint64(halfLife)

	for _, test := range []struct {
		name string
		price, supply Quantity
		sales []resaleSample
		want Quantity
	}{
		{
			name: "scarce",
			price: 100,
			supply: 5,
			sales: nil,
			want: 145,
		},
		{
			name: "common",
			price: 100,
			supply: 50,
			sales: nil,
			want: 114,
		},
		{
			name: "free single copy",
			price: 0,
			supply: 1,
			sales: nil,
			want: 10,
		},
		{
			name: "free scarce",
			price: 0,
			supply: 5,
			sales: nil,
			want: 4,
		},
		{
			name: "free twenty copies",
			price: 0,
			supply: 20,
			sales: nil,
			want: 2,
		},
		{
			name: "free common",
			price: 0,
			supply: 50,
			sales: nil,
			want: 1,
		},
		{
			name: "free large supply",
			price: 0,
			supply: 1_000_000,
			sales: nil,
			want: 1,
		},
		{
			name: "low resale cannot undercut floor",
			price: 0,
			supply: 20,
			sales: {
				{
					At: now,
					Price: 1,
				},
			},
			want: 2,
		},
		{
			name: "floor only applies to free items",
			price: 1,
			supply: 1,
			sales: nil,
			want: 2,
		},
		{
			name: "paid resale of free item",
			price: 0,
			supply: 5,
			sales: {
				{
					At: now,
					Price: 100,
				},
			},
			want: 25,
		},
		{
			name: "recent",
			price: 100,
			supply: 4,
			sales: {
				{
					At: now,
					Price: 300,
				},
			},
			want: 188,
		},
		{
			name: "90 days ago",
			price: 100,
			supply: 4,
			sales: {
				{
					Price: 300,
				},
			},
			want: 171,
		},
		{
			name: "single spike",
			price: 100,
			supply: 4,
			sales: {
				{
					At: now,
					Price: 999_999_999,
				},
			},
			want: 225,
		},
		{
			name: "median cap",
			price: 100,
			supply: 4,
			sales: {
				{
					At: now,
					Price: 100,
				},
				{
					At: now,
					Price: 120,
				},
				{
					At: now,
					Price: 999_999_999,
				},
			},
			want: 172,
		},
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

		defer func() {
			l.Close()
		}()

		e := NewEconomy(l, 0, 0, 0, 0, 0, 0, time.Hour)
		a, b, c := User{"alice"}, User{"bob"}, User{"cara"}
		src, err := e.CreateStaffLimited(c, 4, {
			Enabled: true,
		})

		check(err)

		_, err = e.Purchase(a, src, 0, 1, "initial")

		check(err)
		check(e.EditLimited(src, 0, {
			Revision: 1,
		}))
		time.Sleep(24 * time.Hour)

		value := func(want Quantity) {
			t.Helper()

			got, err := e.TradeValues({{src.Id, 100}})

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
		id := list(a, 999_999_999)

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
		check(l.db.Update(func(tx *bolt.Tx) error {
			return tx.DeleteBucket(resaleHistoryBucket)
		}))
		check(l.Close())

		l, err = NewLedger(path)

		check(err)

		e = NewEconomy(l, 0, 0, 0, 0, 0, 0, time.Hour)

		value(175)
		check(e.EditLimited(src, 21, {
			Revision: 2,
		}))
		value(153)
	})
}
