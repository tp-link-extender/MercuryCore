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

func TestResaleDeadline(t *testing.T) {
	synctest.Test(t, func(t *testing.T) {
		_, e := newTestEconomy(t)
		deadline := time.Now().Add(time.Hour).UnixMilli()
		src, err := e.CreateStaffLimited(User{"staff"}, 2, LimitedSale{
			Enabled: true,
			Deadline: deadline,
		})

		if err != nil {
			t.Fatal(err)
		}

		buyer := User{"buyer"}

		if _, _, err := e.BuyLimitedAsset(buyer, src, 0, 1); err != nil {
			t.Fatal(err)
		}

		time.Sleep(25*time.Hour - time.Millisecond)

		page, err := e.Resellers(src, buyer)
		if err != nil || page.CanSell || page.OpensAt != deadline+86_400_000 {
			t.Fatalf("%+v %v", page, err)
		}

		time.Sleep(time.Millisecond)

		if err := e.ListCopy(src, buyer, 1, 8); err != nil {
			t.Fatal(err)
		}
	})
}

func TestResaleLifecycle(t *testing.T) {
	synctest.Test(t, func(t *testing.T) {
		path := filepath.Join(t.TempDir(), "market.db")
		l := openTestLedger(t, path)
		e := usualEconomy(l)
		a, b, c := User{"a"}, User{"b"}, User{"c"}
		check := func(err error) {
			t.Helper()

			if err != nil {
				t.Fatal(err)
			}
		}
		src, err := e.CreateStaffLimited(User{"creator"}, 4, LimitedSale{
			Enabled: true,
		})

		check(err)

		sellers := []User{{"second"}, {"third"}}

		for _, buyer := range []User{a, sellers[0], sellers[1]} {
			_, _, err = e.BuyLimitedAsset(buyer, src, 0, 1)

			check(err)
		}

		time.Sleep(25 * time.Hour)

		if e.ListCopy(src, a, 1, 5) != ErrResaleLocked {
			t.Fatal("primary still open")
		}

		_, _, err = e.BuyLimitedAsset(b, src, 0, 1)

		check(err)
		time.Sleep(24*time.Hour - time.Millisecond)

		if e.ListCopy(src, a, 1, 5) != ErrResaleLocked {
			t.Fatal("too early")
		}

		time.Sleep(time.Millisecond)

		// An original buyer can collect multiple resale copies, each retaining its own serial.
		_, err = e.MintCurrency(a, 7)

		check(err)

		for i, seller := range sellers {
			check(e.ListCopy(src, seller, Quantity(i+2), Quantity(i+3)))
		}

		available, err := e.Resellers(src, a)

		check(err)

		if len(available.Offers) != 2 {
			t.Fatalf("expected 2 resale offers for an existing owner, got %+v", available)
		}

		for _, offer := range available.Offers {
			check(e.BuyResale(src, a, offer.Serial, offer.Price, offer.ID))
		}

		collected, err := e.Resellers(src, a)

		check(err)

		if !slices.Equal(collected.Copies, []CopyRange{{1, 1}, {2, 2}, {3, 3}}) || len(collected.Offers) != 0 || collected.Sold != 4 {
			t.Fatalf("expected distinct serials for all 3 copies, got %+v", collected)
		}

		expectPurchased(t, e, a, src, 3, 0)

		wardrobe, err := e.Wardrobe(a)
		check(err)
		if wardrobe.Bought[src.Id] == 0 {
			t.Fatal("a resale should appear in recent purchases")
		}

		for i, seller := range sellers {
			expectPurchased(t, e, seller, src, 0, Quantity(i+3))
		}

		if e.ListCopy(src, b, 1, 3) == nil || e.ListCopy(src, a, 2, 1_000_000_000) == nil {
			t.Fatal("wrong owner or invalid price")
		}

		check(e.ListCopy(src, a, 2, 10))
		check(e.ListCopy(src, a, 1, 5))
		check(e.ListCopy(src, a, 3, 0))

		free, err := e.Resellers(src, b)

		check(err)

		catalog, err := e.LimitedListings()

		check(err)

		if len(free.Offers) != 3 || free.Offers[0].Serial != 3 || catalog[0].BestPrice == nil || *catalog[0].BestPrice != 0 {
			t.Fatalf("free copy must be the best price: %+v", free)
		}

		check(e.CancelResale(src, a, 3, free.Offers[0].ID))

		if e.ListCopy(src, a, 1, 1) == nil {
			t.Fatal("duplicate")
		}

		page, err := e.Resellers(src, b)

		check(err)

		if len(page.Offers) != 2 || page.Offers[0].Serial != 1 || page.Copies[0].First != 4 {
			t.Fatalf("%+v", page)
		}

		id := page.Offers[0].ID
		if e.CancelResale(src, b, 1, id) == nil || e.BuyResale(src, a, 1, 5, id) == nil || e.BuyResale(src, b, 1, 5, id) == nil {
			t.Fatal("wrong seller, self purchase or insufficient funds")
		}

		check(e.CancelResale(src, a, 1, id))
		check(e.ListCopy(src, a, 1, 5))

		_, err = e.MintCurrency(b, 20)

		check(err)

		_, err = e.MintCurrency(c, 20)

		check(err)

		if e.BuyResale(src, b, 1, 5, id) == nil {
			t.Fatal("stale offer")
		}

		page, err = e.Resellers(src, a)

		check(err)

		id = page.Offers[0].ID

		if e.BuyResale(src, b, 1, 4, id) == nil {
			t.Fatal("changed price")
		}

		results := make(chan User, 2)

		for _, buyer := range []User{b, c} {
			go func() {
				if e.BuyResale(src, buyer, 1, 5, id) == nil {
					results <- buyer
				} else {
					results <- User{}
				}
			}()
		}

		first, second := <-results, <-results
		if first.Id == "" == (second.Id == "") {
			t.Fatal("expected exactly one buyer")
		}

		if first.Id == "" {
			first = second
		}

		check(l.Close())

		e = usualEconomy(openTestLedger(t, path))

		check(e.BuyResale(src, first, 1, 5, id))

		if e.Balance(a) != 5 || e.Balance(first) != 15 || e.OwnsMany(a, src.Create()) != 2 {
			t.Fatal("wrong settlement")
		}

		inventory, err := e.InventoryCopies(a, []uint32{src.Id})

		check(err)

		if !slices.Equal(inventory[src.Id], []CopyRange{{2, 2}, {3, 3}}) {
			t.Fatalf("expected the remaining serials after resale: %+v", inventory)
		}

		listings, err := e.LimitedListings()

		check(err)

		if listings[0].BestPrice == nil || *listings[0].BestPrice != 10 {
			t.Fatal("best price")
		}

		check(e.ListCopy(src, first, 1, 2))

		if !errors.Is(e.ListCopy(src, a, 1, 4), ErrListingChanged) {
			t.Fatal("serial changed hands")
		}

		check(e.EditLimited(src, 1, LimitedSale{
			Enabled: true,
			Revision: 1,
		}))

		if _, _, err := e.BuyLimitedAsset(a, src, 0, 1); !errors.Is(err, ErrLimitedOwned) {
			t.Fatalf("resale copies must count towards ownership when the original sale reopens: %v", err)
		}

		page, err = e.Resellers(src, a)

		check(err)

		if page.CanSell || len(page.Offers) != 0 {
			t.Fatal("reopened")
		}

		check(e.EditLimited(src, 0, LimitedSale{
			Revision: 2,
		}))
		time.Sleep(24 * time.Hour)
		check(e.ListCopy(src, a, 2, 7))
	})
}
