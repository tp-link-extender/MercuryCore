package ledger_test

import (
	"path/filepath"
	"testing"
	"testing/synctest"
	"time"

	. "Economy/ledger"
)

func checkTradeValue(t *testing.T, e *Economy, src LimitedSource, price, want Quantity) {
	t.Helper()

	got, err := e.TradeValues([]TradeValueRequest{{ID: src.Id, OriginalPrice: price}})
	if err != nil || len(got) != 1 || got[0].ID != src.Id || got[0].RTV != want {
		t.Fatalf("trade value at %v: got %+v, want %d, error %v", time.Now(), got, want, err)
	}
}

func TestTradeValueOffsaleCooldown(t *testing.T) {
	synctest.Test(t, func(t *testing.T) {
		path := filepath.Join(t.TempDir(), "cooldown.db")
		l := openTestLedger(t, path)
		e := usualEconomy(l)
		src, err := e.CreateStaffLimited(User{"creator"}, 4, LimitedSale{Enabled: true})
		if err != nil {
			t.Fatal(err)
		}
		if _, err := e.Purchase(User{"buyer"}, src, 0, 1, "first"); err != nil {
			t.Fatal(err)
		}

		edit := func(revision uint64, add Quantity, enabled bool) {
			t.Helper()
			if err := e.EditLimited(src, add, LimitedSale{Revision: revision, Enabled: enabled}); err != nil {
				t.Fatal(err)
			}
		}

		const week = 7 * 24 * time.Hour
		edit(1, 0, false)
		time.Sleep(week - time.Millisecond)
		checkTradeValue(t, e, src, 100, 150)

		// Even a brief reopening starts a fresh wait on the next closure.
		edit(2, 0, true)
		time.Sleep(time.Millisecond)
		edit(3, 0, false)
		time.Sleep(week - time.Millisecond)
		checkTradeValue(t, e, src, 100, 150)
		if err := l.Close(); err != nil {
			t.Fatal(err)
		}
		e = usualEconomy(openTestLedger(t, path))
		time.Sleep(time.Millisecond)
		checkTradeValue(t, e, src, 100, 200)
		checkTradeValue(t, e, src, 0, 10)

		// Additional stock held offsale is still unsold. All 9 copies count as soon as the sale reopens.
		edit(4, 5, false)
		checkTradeValue(t, e, src, 100, 200)
		edit(5, 0, true)
		checkTradeValue(t, e, src, 100, 133)
		rows, err := e.LimitedListings()
		if err != nil || len(rows) != 1 || !rows[0].Available || rows[0].Remaining != 8 {
			t.Fatalf("expected all unsold stock to remain available: %+v, %v", rows, err)
		}
	})
}

func TestTradeValueScheduledClosure(t *testing.T) {
	synctest.Test(t, func(t *testing.T) {
		_, e := newTestEconomy(t)
		src, err := e.CreateStaffLimited(User{"creator"}, 16, LimitedSale{
			Enabled: true,
			Deadline: time.Now().Add(time.Hour).UnixMilli(),
		})
		if err != nil {
			t.Fatal(err)
		}
		for _, buyer := range []User{{"alice"}, {"bob"}} {
			if _, err := e.Purchase(buyer, src, 0, 1, "first"); err != nil {
				t.Fatal(err)
			}
		}
		time.Sleep(time.Hour + 7*24*time.Hour - time.Millisecond)
		checkTradeValue(t, e, src, 100, 125)
		time.Sleep(time.Millisecond)
		checkTradeValue(t, e, src, 100, 171)

		if err := e.EditLimited(src, 0, LimitedSale{Revision: 1, Enabled: true}); err != nil {
			t.Fatal(err)
		}
		time.Sleep(8 * 24 * time.Hour)
		checkTradeValue(t, e, src, 100, 125)
	})
}

func TestTradeValueSoldOutSupply(t *testing.T) {
	synctest.Test(t, func(t *testing.T) {
		_, e := newTestEconomy(t)
		src, err := e.CreateStaffLimited(User{"creator"}, 2, LimitedSale{Enabled: true})
		if err != nil {
			t.Fatal(err)
		}
		for _, buyer := range []User{{"alice"}, {"bob"}} {
			if _, err := e.Purchase(buyer, src, 0, 1, "first"); err != nil {
				t.Fatal(err)
			}
		}
		checkTradeValue(t, e, src, 100, 171)
		time.Sleep(7 * 24 * time.Hour)
		checkTradeValue(t, e, src, 100, 171)
	})
}
