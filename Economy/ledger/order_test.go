package ledger_test

import (
	. "Economy/ledger"
	"testing"
	"time"
)

// Transfers are replayed in ID order when a ledger is opened. If the clock steps back, a transfer that spends currency must still be replayed after the one that provided it, or the ledger can never be opened again.
func TestReopenAfterClockStepsBack(t *testing.T) {
	name := t.TempDir() + "/ledger.db"
	l, err := NewLedger(name)

	if err != nil {
		t.Fatalf("create ledger: %v", err)
	}

	u := User{"user"}
	ahead := uint64(time.Now().Add(time.Hour).UnixNano())

	if err := l.Transfer(NewTransferID(ahead, "ahead"), Transfer{
		{
			Owner: u,
		},
		{
			Items: Items{
				Many: ItemsMany{
					Currency{}: 100,
				},
			},
		},
	}); err != nil {
		t.Fatalf("Transfer: %v", err)
	}

	e := NewEconomy(l, 10, 10, 10, 10, 10, 10, time.Hour)
	place, _, err := e.CreatePlace(u)

	if err != nil {
		t.Fatalf("CreatePlace: %v", err)
	}

	src, _, err := e.CreateLimitedSource(u, 1)
	if err != nil {
		t.Fatalf("CreateLimitedSource: %v", err)
	}

	if err := l.Close(); err != nil {
		t.Fatalf("Close: %v", err)
	}

	// The order has to hold across a restart too, before any new transfer has been made
	for range 2 {
		l, err = NewLedger(name)

		if err != nil {
			t.Fatalf("reopen ledger: %v", err)
		}

		e = NewEconomy(l, 10, 10, 10, 10, 10, 10, time.Hour)

		if !e.OwnsOne(u, place) || !e.OwnsOne(u, src) {
			t.Fatalf("expected the place and source to survive reopening")
		}

		if _, _, err := e.CreateGroup(u); err != nil {
			t.Fatalf("CreateGroup: %v", err)
		}

		history, err := e.TransferHistory(1)
		if err != nil {
			t.Fatalf("TransferHistory: %v", err)
		}

		if len(history) != 1 || history[0].Transfer[0].Owner != u || len(history[0].Transfer[1].Items.One) != 1 {
			t.Fatalf("expected the group creation to be the newest transfer, got %v", history)
		}

		if err := l.Close(); err != nil {
			t.Fatalf("Close: %v", err)
		}
	}
}
