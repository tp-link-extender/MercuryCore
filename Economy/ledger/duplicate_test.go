package ledger_test

import (
	"errors"
	"path/filepath"
	"testing"
	"time"

	. "Economy/ledger"
)

// Two sources or places with the same id would share one ownership index and could be sold twice, so a mint must never reuse an id.
func TestDuplicateMintedItemIDRejected(t *testing.T) {
	l, err := NewLedger(filepath.Join(t.TempDir(), "ledger.db"))
	if err != nil {
		t.Fatalf("create ledger: %v", err)
	}

	defer l.Close()

	e := NewEconomy(l, 10, 10, 10, 10, 10, 10, time.Hour)
	first := User{"first"}
	second := User{"second"}

	if _, err := e.MintCurrency(first, 10); err != nil {
		t.Fatalf("MintCurrency: %v", err)
	}

	place, _, err := e.CreatePlace(first)
	if err != nil {
		t.Fatalf("CreatePlace: %v", err)
	}

	duplicate := Transfer{
		{
			Owner: second,
		},
		{
			Items: Items{
				One: ItemsOne{
					place: {},
				},
			},
		},
	}
	err = l.Transfer(MakeTransferID(), duplicate)

	if !errors.Is(err, ErrDuplicateItemID) {
		t.Fatalf("expected ErrDuplicateItemID, got %v", err)
	}

	if e.OwnsOne(second, place) {
		t.Fatalf("second user must not own place %v after a rejected mint", place)
	}

	if owners := e.OwnersOne(place); len(owners) != 1 {
		t.Fatalf("expected only the original owner, got %d owners", len(owners))
	}
}

func TestLimitedSourceReservesCatalogID(t *testing.T) {
	l := openTestLedger(t, filepath.Join(t.TempDir(), "ledger.db"))
	e := NewEconomy(l, 0, 0, 0, 0, 0, 0, time.Hour)

	src, err := e.CreateStaffLimited(User{"staff"}, 2, LimitedSale{})
	if err != nil {
		t.Fatal(err)
	}

	if _, err := e.CreateUnlimitedSourceAt(User{"another"}, UnlimitedSource{src.Id}); !errors.Is(err, ErrDuplicateItemID) {
		t.Fatalf("unlimited source reused limited ID: %v", err)
	}
}
