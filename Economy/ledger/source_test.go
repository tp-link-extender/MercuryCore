package ledger_test

import (
	"errors"
	"testing"

	. "Economy/ledger"
)

// the asset itself is still one-per-person, so a second purchase has to be rejected
func TestBuyingOwnedUnlimitedAssetFails(t *testing.T) {
	_, e := newTestEconomy(t)
	buyer := User{"buyer"}
	creator := User{"creator"}

	fund(t, e, creator, buyer)

	src, _, err := e.CreateUnlimitedSource(creator)
	if err != nil {
		t.Fatalf("CreateUnlimitedSource: %v", err)
	}

	if _, _, err := e.BuyUnlimitedAsset(buyer, src, 10); err != nil {
		t.Fatalf("BuyUnlimitedAsset: %v", err)
	}

	before := e.Balance(buyer)

	if _, _, err := e.BuyUnlimitedAsset(buyer, src, 10); err == nil {
		t.Fatalf("expected a second purchase to fail")
	}

	if got := e.Balance(buyer); got != before {
		t.Fatalf("expected a rejected purchase to cost nothing, balance went %d -> %d", before, got)
	}
}

func TestUnlimitedCreatorReceivesCopy(t *testing.T) {
	_, e := newTestEconomy(t)
	creator := User{"creator"}

	fund(t, e, creator)

	src, _, err := e.CreateUnlimitedSource(creator)
	if err != nil {
		t.Fatalf("CreateUnlimitedSource: %v", err)
	}

	before := e.Balance(creator)
	if !e.OwnsOne(creator, src.Create()) {
		t.Fatal("missing creator copy")
	}
	if _, _, err := e.BuyUnlimitedAsset(creator, src, 10); err == nil {
		t.Fatal("duplicate purchase succeeded")
	}
	if got := e.Balance(creator); got != before {
		t.Fatalf("expected the balance to be unchanged at %d, got %d", before, got)
	}
}

// a real source must still be able to issue its asset after the ownership check
func TestIssuedUnlimitedSourceCanMint(t *testing.T) {
	_, e := newTestEconomy(t)
	buyer := User{"buyer"}
	creator := User{"creator"}

	fund(t, e, creator, buyer)

	src, _, err := e.CreateUnlimitedSource(creator)
	if err != nil {
		t.Fatalf("CreateUnlimitedSource: %v", err)
	}

	before := e.Balance(creator)

	if _, _, err := e.BuyUnlimitedAsset(buyer, src, 10); err != nil {
		t.Fatalf("BuyUnlimitedAsset: %v", err)
	}

	if !e.OwnsOne(buyer, src.Create()) {
		t.Fatalf("expected %v to own %v", buyer, src.Create())
	}

	if got := e.Balance(creator); got != before+10 {
		t.Fatalf("expected the creator to be paid 10, balance went %d -> %d", before, got)
	}
}

func TestUnissuedPackageSourceCannotMint(t *testing.T) {
	_, e := newTestEconomy(t)
	buyer := User{"buyer"}
	creator := User{"creator"}

	fund(t, e, creator, buyer)

	comp, _, err := e.CreateUnlimitedSource(creator)
	if err != nil {
		t.Fatalf("CreateUnlimitedSource: %v", err)
	}

	// give an unissued package source real contents, so this can't be rejected by the empty-package check
	src := RandPackageSource()
	if e.OwnsOne(creator, src) {
		t.Fatalf("expected %v not to be owned yet", src)
	}

	if _, err := e.AddPackageComponents(creator, src, []PackageComponent{comp}); err != nil {
		t.Fatalf("AddPackageComponents: %v", err)
	}

	before := e.Balance(buyer)
	beforeHistory, err := e.TransferHistory(10)

	if err != nil {
		t.Fatalf("TransferHistory: %v", err)
	}

	pkg, _, err := e.BuyPackage(buyer, src, 10)
	if err == nil {
		t.Fatalf("expected an unissued package source to be rejected")
	}

	if errors.Is(err, ErrEmptyPackage) {
		t.Fatalf("expected rejection for source ownership, not emptiness: %v", err)
	}

	if e.OwnsOne(buyer, pkg) {
		t.Fatalf("expected the buyer not to receive %v", pkg)
	}

	if got := e.Balance(buyer); got != before {
		t.Fatalf("expected a rejected purchase to cost nothing, balance went %d -> %d", before, got)
	}

	afterHistory, err := e.TransferHistory(10)
	if err != nil {
		t.Fatalf("TransferHistory: %v", err)
	}

	if len(afterHistory) != len(beforeHistory) {
		t.Fatalf("expected a rejected purchase to write no transfers, history went %d -> %d", len(beforeHistory), len(afterHistory))
	}
}

func TestUnissuedUnlimitedSourceCannotMint(t *testing.T) {
	_, e := newTestEconomy(t)
	buyer := User{"buyer"}

	fund(t, e, buyer)

	before := e.Balance(buyer)
	beforeHistory, err := e.TransferHistory(10)

	if err != nil {
		t.Fatalf("TransferHistory: %v", err)
	}

	// this source was never created through the Economy service, so nobody owns it
	src := UnlimitedSource{
		Id: 987_654_321,
	}
	asset, _, err := e.BuyUnlimitedAsset(buyer, src, 10)

	if err == nil {
		t.Fatalf("expected an unissued source to be rejected")
	}

	if e.OwnsOne(buyer, asset) {
		t.Fatalf("expected the buyer not to receive %v", asset)
	}

	if got := e.Balance(buyer); got != before {
		t.Fatalf("expected a rejected purchase to cost nothing, balance went %d -> %d", before, got)
	}

	afterHistory, err := e.TransferHistory(10)
	if err != nil {
		t.Fatalf("TransferHistory: %v", err)
	}

	if len(afterHistory) != len(beforeHistory) {
		t.Fatalf("expected a rejected purchase to write no transfers, history went %d -> %d", len(beforeHistory), len(afterHistory))
	}
}

func TestBackfillCreatorCopies(t *testing.T) {
	path := t.TempDir() + "/legacy.db"
	l := openTestLedger(t, path)
	user := User{"legacy"}
	src := RandUnlimitedSource()
	if err := l.Transfer(NewTransferID(1, "legacy"), Transfer{{Owner: user}, {Items: {One: {src: {}}}}}); err != nil {
		t.Fatal(err)
	}
	for range 2 {
		if err := l.Close(); err != nil {
			t.Fatal(err)
		}
		l = openTestLedger(t, path)
		if !l.OwnsOne(user, src.Create()) {
			t.Fatal("missing legacy creator copy")
		}
		if count, err := usualEconomy(l).CountSales(src.Create()); err != nil || count != 0 {
			t.Fatalf("creator backfill counted as a sale: %d, %v", count, err)
		}
	}
}
