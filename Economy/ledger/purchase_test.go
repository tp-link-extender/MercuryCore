package ledger_test

import (
	"errors"
	"sync"
	"testing"
	"time"

	. "Economy/ledger"
)

const (
	otherPurchaseKey = "0b0f1d5e-3c57-4b0e-9d0c-6f6f0a4f7a12"
	purchaseKey = "0b0f1d5e-3c57-4b0e-9d0c-6f6f0a4f7a11"
)

func expectPurchased(t *testing.T, e *Economy, buyer User, src LimitedSource, copies, balance Quantity) {
	t.Helper()

	if got := e.OwnsMany(buyer, src.Create()); got != copies {
		t.Fatalf("expected %d copies, got %d", copies, got)
	}

	if got := e.Balance(buyer); got != balance {
		t.Fatalf("expected a balance of %d, got %d", balance, got)
	}
}

func purchaseTest(t *testing.T) (name string, l *Ledger, e *Economy, buyer User, src LimitedSource) {
	t.Helper()

	name = t.TempDir() + "/ledger.db"

	l, err := NewLedger(name)
	if err != nil {
		t.Fatal(err)
	}

	t.Cleanup(func() {
		l.Close()
	})

	e = NewEconomy(l, 10, 10, 100, 10, 10, 10, time.Hour)
	buyer = User{"buyer"}
	creator := User{"creator"}

	fund(t, e, buyer, creator)

	src, _, err = e.CreateLimitedSource(creator, 5)
	if err != nil {
		t.Fatal(err)
	}

	return name, l, e, buyer, src
}

func TestConcurrentDuplicatePurchase(t *testing.T) {
	_, _, e, buyer, src := purchaseTest(t)

	var wg sync.WaitGroup

	tids := make([]TransferID, 16)
	errs := make([]error, len(tids))

	for i := range tids {
		wg.Go(func() {
			tids[i], errs[i] = e.Purchase(buyer, src, 30, 1, purchaseKey)
		})
	}

	wg.Wait()

	for i := range tids {
		if errs[i] != nil || tids[i] != tids[0] {
			t.Fatalf("expected every request to return %v, got %v: %v", tids[0], tids[i], errs[i])
		}
	}

	expectPurchased(t, e, buyer, src, 1, 170)
}

func TestLimitedOriginalPurchaseLimit(t *testing.T) {
	_, _, e, buyer, src := purchaseTest(t)

	for _, qty := range []Quantity{0, 2} {
		if _, err := e.Purchase(buyer, src, 30, qty, purchaseKey); !errors.Is(err, ErrPurchaseQuantity) {
			t.Fatalf("quantity %d: %v", qty, err)
		}
	}

	expectPurchased(t, e, buyer, src, 0, 200)

	results := make(chan error, 2)

	for _, key := range []string{purchaseKey, otherPurchaseKey} {
		go func() {
			_, err := e.Purchase(buyer, src, 30, 1, key)
			results <- err
		}()
	}

	first, second := <-results, <-results
	if first == nil {
		first, second = second, first
	}

	if !errors.Is(first, ErrLimitedOwned) || second != nil {
		t.Fatalf("expected exactly one original purchase, got %v and %v", first, second)
	}

	expectPurchased(t, e, buyer, src, 1, 170)

	if left := e.OwnersMany(src.Create())[src]; left != 4 {
		t.Fatalf("expected 4 copies in stock, got %d", left)
	}
}

func TestPurchaseKeyIsBoundToItsPurchase(t *testing.T) {
	_, _, e, buyer, src := purchaseTest(t)
	other := User{"other"}

	fund(t, e, other)

	second, _, err := e.CreateUnlimitedSource(other)
	if err != nil {
		t.Fatal(err)
	}

	if _, err := e.Purchase(buyer, src, 30, 1, purchaseKey); err != nil {
		t.Fatal(err)
	}

	for name, reuse := range map[string]func() (TransferID, error){
		"price": func() (TransferID, error) {
			return e.Purchase(buyer, src, 29, 1, purchaseKey)
		},
		"quantity": func() (TransferID, error) {
			return e.Purchase(buyer, src, 30, 2, purchaseKey)
		},
		"source": func() (TransferID, error) {
			return e.Purchase(buyer, second, 30, 1, purchaseKey)
		},
	} {
		if _, err := reuse(); !errors.Is(err, ErrPurchaseKeyReused) {
			t.Errorf("expected a different %s to be refused, got %v", name, err)
		}
	}

	expectPurchased(t, e, buyer, src, 1, 170)
	// another user's key is their own: it neither returns nor blocks the first purchase
	if _, err := e.Purchase(other, src, 30, 1, purchaseKey); err != nil {
		t.Fatal(err)
	}

	expectPurchased(t, e, other, src, 1, 160)
}

func TestPurchaseRetryChargesOnce(t *testing.T) {
	name, l, e, buyer, src := purchaseTest(t)

	first, err := e.Purchase(buyer, src, 30, 1, purchaseKey)
	if err != nil {
		t.Fatal(err)
	}

	// a later transfer must not stop the retry from finding the original
	if _, _, err := e.CreateGroup(buyer); err != nil {
		t.Fatal(err)
	}

	retry, err := e.Purchase(buyer, src, 30, 1, purchaseKey)
	if err != nil || retry != first {
		t.Fatalf("expected the retry to return %v, got %v: %v", first, retry, err)
	}

	expectPurchased(t, e, buyer, src, 1, 160)
	// the key has to outlive a crash after the commit
	if err := l.Close(); err != nil {
		t.Fatal(err)
	}

	l, err = NewLedger(name)
	if err != nil {
		t.Fatalf("reopen: %v", err)
	}

	defer l.Close()

	e = NewEconomy(l, 10, 10, 100, 10, 10, 10, time.Hour)

	if retry, err := e.Purchase(buyer, src, 30, 1, purchaseKey); err != nil || retry != first {
		t.Fatalf("expected the retry to return %v after reopening, got %v: %v", first, retry, err)
	}

	expectPurchased(t, e, buyer, src, 1, 160)

	if _, err := e.Purchase(buyer, src, 30, 1, otherPurchaseKey); !errors.Is(err, ErrLimitedOwned) {
		t.Fatalf("expected a second original purchase to fail after restart, got %v", err)
	}

	expectPurchased(t, e, buyer, src, 1, 160)
}

// Assets that can only be owned once would refuse the retry if the key were checked after ownership.
func TestPurchaseRetryOfSingleItems(t *testing.T) {
	_, _, e, buyer, _ := purchaseTest(t)
	creator := User{"creator"}

	src, _, err := e.CreateUnlimitedSource(creator)
	if err != nil {
		t.Fatal(err)
	}

	comp, _, err := e.CreateUnlimitedSource(creator)
	if err != nil {
		t.Fatal(err)
	}

	pkg, _, err := e.CreatePackageSource(creator, []PackageComponent{comp})
	if err != nil {
		t.Fatal(err)
	}

	for key, source := range map[string]Source{purchaseKey: src, otherPurchaseKey: pkg} {
		before := e.Balance(buyer)

		for range 2 {
			if _, err := e.Purchase(buyer, source, 30, 1, key); err != nil {
				t.Fatalf("%v: %v", source, err)
			}
		}

		if got := e.Balance(buyer); got != before-30 {
			t.Fatalf("expected %v to be charged once, balance went %d -> %d", source, before, got)
		}

		if _, err := e.Purchase(buyer, source, 30, 2, key); !errors.Is(err, ErrPurchaseQuantity) {
			t.Fatalf("expected ErrPurchaseQuantity, got %v", err)
		}
	}
}

func TestRefusedPurchaseLeavesKeyUnused(t *testing.T) {
	_, _, e, buyer, src := purchaseTest(t)

	if _, err := e.Purchase(buyer, src, 300, 1, purchaseKey); err == nil {
		t.Fatal("expected an unaffordable purchase to fail")
	}

	if _, err := e.Purchase(buyer, src, 30, 1, purchaseKey); err != nil {
		t.Fatalf("expected the key to be usable after a refusal: %v", err)
	}

	expectPurchased(t, e, buyer, src, 1, 170)
}
