package ledger_test

import (
	"errors"
	"path/filepath"
	"testing"
	"time"

	. "Economy/ledger"

	bolt "go.etcd.io/bbolt"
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

func TestCheckedEditBindsRequestAcrossRestart(t *testing.T) {
	path := filepath.Join(t.TempDir(), "sales.db")
	l := openTestLedger(t, path)
	e := usualEconomy(l)
	src, err := e.CreateStaffLimited(User{"staff"}, 2, LimitedSale{})
	if err != nil {
		t.Fatal(err)
	}
	edit := LimitedSale{Enabled: true, Deadline: time.Now().Add(time.Hour).UnixMilli(), Revision: 1, LastEdit: "restock"}
	if err := e.EditLimitedChecked(src, 3, edit, false); err != nil {
		t.Fatal(err)
	}
	if err := l.Close(); err != nil {
		t.Fatal(err)
	}

	e = usualEconomy(openTestLedger(t, path))
	reject := func(add Quantity, changed LimitedSale, expected bool) {
		t.Helper()
		if err := e.EditLimitedChecked(src, add, changed, expected); !errors.Is(err, ErrSaleChanged) {
			t.Fatalf("changed request accepted: add=%d sale=%+v expected=%t err=%v", add, changed, expected, err)
		}
	}
	reject(4, edit, false)
	reject(3, edit, true)
	changed := edit
	changed.Enabled = false
	reject(3, changed, false)
	changed = edit
	changed.Deadline++
	reject(3, changed, false)
	changed = edit
	changed.Revision++
	reject(3, changed, false)

	if err := e.EditLimitedChecked(src, 3, edit, false); err != nil {
		t.Fatalf("exact retry: %v", err)
	}
	rows, err := e.LimitedListings()
	if err != nil || len(rows) != 1 || rows[0].Remaining != 5 || rows[0].Revision != 2 || !rows[0].Available || rows[0].Deadline != edit.Deadline || rows[0].LastRequest != nil || rows[0].LastEdit != "" {
		t.Fatalf("unexpected listing: %+v, %v", rows, err)
	}
	page, err := e.Resellers(src, User{"buyer"})
	if err != nil || page.Sale.LastEdit != "" || page.Sale.LastRequest != nil {
		t.Fatalf("unexpected reseller page: %+v, %v", page, err)
	}
}

func TestLegacyCheckedEditCannotConfirmUnknownParameters(t *testing.T) {
	path := filepath.Join(t.TempDir(), "legacy.db")
	l := openTestLedger(t, path)
	src, err := usualEconomy(l).CreateStaffLimited(User{"staff"}, 5, LimitedSale{Enabled: true})
	if err != nil {
		t.Fatal(err)
	}
	if err := l.Close(); err != nil {
		t.Fatal(err)
	}

	db, err := bolt.Open(path, 0o600, nil)
	if err != nil {
		t.Fatal(err)
	}
	err = db.Update(func(tx *bolt.Tx) error {
		legacy := []byte(`{"Enabled":true,"Revision":2,"LastEdit":"legacy"}`)
		return tx.Bucket([]byte("limitedSales")).Put([]byte(src.String()), legacy)
	})
	if closeErr := db.Close(); closeErr != nil {
		t.Fatal(closeErr)
	}
	if err != nil {
		t.Fatal(err)
	}

	e := usualEconomy(openTestLedger(t, path))
	edit := LimitedSale{Enabled: true, Revision: 1, LastEdit: "legacy"}
	if err := e.EditLimitedChecked(src, 2, edit, false); !errors.Is(err, ErrEditUnverified) {
		t.Fatalf("unverifiable retry: %v", err)
	}
	edit.Revision = 2
	edit.LastEdit = "new"
	if err := e.EditLimitedChecked(src, 1, edit, true); err != nil {
		t.Fatal(err)
	}
	if got := e.OwnsMany(src, src.Create()); got != 6 {
		t.Fatalf("expected only the new edit to change stock, got %d", got)
	}
}

func TestCheckedDeadlineOnlyEdit(t *testing.T) {
	l := openTestLedger(t, filepath.Join(t.TempDir(), "sales.db"))
	defer l.Close()
	e := usualEconomy(l)
	now := time.Now()
	src, err := e.CreateStaffLimited(User{"staff"}, 4, LimitedSale{
		Enabled: true,
		Deadline: now.Add(2 * time.Hour).UnixMilli(),
	})
	if err != nil {
		t.Fatal(err)
	}

	for i, change := range []time.Duration{time.Hour, 3 * time.Hour} {
		edit := LimitedSale{
			Enabled: true,
			Deadline: now.Add(change).UnixMilli(),
			Revision: uint64(i + 1),
			LastEdit: change.String(),
		}
		if err := e.EditLimitedChecked(src, 0, edit, true); err != nil {
			t.Fatal(err)
		}
		rows, err := e.LimitedListings()
		if err != nil || len(rows) != 1 || !rows[0].Available || rows[0].Remaining != 4 || rows[0].Deadline != edit.Deadline || rows[0].Revision != edit.Revision+1 {
			t.Fatalf("deadline-only edit: %v %v", rows, err)
		}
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
