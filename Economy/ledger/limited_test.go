package ledger_test

import (
	"errors"
	"path/filepath"
	"testing"
	"time"

	. "Economy/ledger"
)

func TestCheckedRestockAfterFinalPurchase(t *testing.T) {
	l := openTestLedger(t, filepath.Join(t.TempDir(), "sales.db"))
	defer l.Close()
	e := usualEconomy(l)
	src, err := e.CreateStaffLimited(User{"staff"}, 1, LimitedSale{Enabled: true})
	if err != nil {
		t.Fatal(err)
	}
	if _, err := e.Purchase(User{"buyer"}, src, 0, 1, "last"); err != nil {
		t.Fatal(err)
	}

	restock := LimitedSale{Enabled: true, Revision: 1, LastEdit: "stale"}
	if err := e.EditLimitedChecked(src, 3, restock, true); !errors.Is(err, ErrSaleChanged) {
		t.Fatalf("stale restock: %v", err)
	}
	restock.Enabled = false
	restock.LastEdit = "restock"
	for range 2 {
		if err := e.EditLimitedChecked(src, 3, restock, false); err != nil {
			t.Fatal(err)
		}
	}
	rows, err := e.LimitedListings()
	if err != nil || len(rows) != 1 || rows[0].Available || rows[0].Remaining != 3 || rows[0].Revision != 2 {
		t.Fatalf("closed restock after retry: %v %v", rows, err)
	}
	restock.LastEdit = "different"
	if err := e.EditLimitedChecked(src, 3, restock, false); !errors.Is(err, ErrSaleChanged) {
		t.Fatalf("stale edit with different ID: %v", err)
	}
}

func TestLimitedSaleEdits(t *testing.T) {
	path := filepath.Join(t.TempDir(), "sales.db")
	l := openTestLedger(t, path)
	e := usualEconomy(l)
	src, err := e.CreateStaffLimited(User{"staff"}, 1, LimitedSale{})

	if err != nil {
		t.Fatal(err)
	}

	buyer := User{"buyer"}

	if _, err := e.Purchase(buyer, src, 0, 1, "first"); !errors.Is(err, ErrSaleClosed) {
		t.Fatalf("initially offsale: %v", err)
	}

	next := LimitedSale{
		Enabled: true,
		Revision: 1,
		Deadline: time.Now().UnixMilli(),
	}

	if err := e.EditLimited(src, 3, next); !errors.Is(err, ErrSaleChanged) {
		t.Fatalf("expired deadline: %v", err)
	}

	next.Deadline = time.Now().Add(time.Hour).UnixMilli()

	if err := e.EditLimited(src, 3, next); err != nil {
		t.Fatal(err)
	}

	if err := e.EditLimited(src, 3, next); !errors.Is(err, ErrSaleChanged) {
		t.Fatalf("duplicate restock: %v", err)
	}

	if _, err := e.Purchase(buyer, src, 0, 1, "first"); err != nil {
		t.Fatal(err)
	}

	if err := e.EditLimited(src, 0, LimitedSale{
		Revision: 2,
	}); err != nil {
		t.Fatal(err)
	}

	if err := l.Close(); err != nil {
		t.Fatal(err)
	}

	e = usualEconomy(openTestLedger(t, path))

	if _, err := e.Purchase(buyer, src, 0, 1, "first"); err != nil {
		t.Fatal(err)
	}

	if _, _, err := e.BuyLimitedAsset(buyer, src, 0, 1); !errors.Is(err, ErrSaleClosed) {
		t.Fatalf("closed after restart: %v", err)
	}

	rows, err := e.LimitedListings()
	if err != nil || len(rows) != 1 || rows[0].Remaining != 3 || rows[0].Available {
		t.Fatalf("listings: %v %v", rows, err)
	}

	if next.Open(next.Deadline) || !next.Open(next.Deadline-1) {
		t.Fatal("wrong deadline boundary")
	}
}
