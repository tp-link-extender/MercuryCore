package ledger

import (
	"path/filepath"
	"testing"

	bolt "go.etcd.io/bbolt"
)

func mintedItems(qty Quantity) Items {
	return Items{
		Many: ItemsMany{
			Currency{
				Id: 0,
			}: qty,
		},
	}
}

// A ledger written before the owner history index existed gets it
// backfilled on open, and per-owner history stays correct afterwards.
func TestOwnerHistoryBackfilledAfterIndexLoss(t *testing.T) {
	path := filepath.Join(t.TempDir(), "legacy.db")
	alice := User{
		Id: "alice",
	}
	bob := User{
		Id: "bob",
	}

	l, err := NewLedger(path)
	if err != nil {
		t.Fatalf("create ledger: %v", err)
	}

	mint := Transfer{
		{
			Owner: alice,
		},
		{
			Items: mintedItems(10),
		},
	}
	mintID := MakeTransferID()

	if err := l.Transfer(mintID, mint); err != nil {
		t.Fatalf("mint: %v", err)
	}

	pay := Transfer{
		{
			Owner: bob,
		},
		{
			Owner: alice,
			Items: mintedItems(3),
		},
	}
	payID := MakeTransferID()

	if err := l.Transfer(payID, pay); err != nil {
		t.Fatalf("pay: %v", err)
	}

	history, err := l.TransferHistoryOwner(10, bob)
	if err != nil {
		t.Fatalf("history before index loss: %v", err)
	}

	if len(history) != 1 || history[0].ID != payID {
		t.Fatalf("expected bob's payment in history, got %v", history)
	}

	if err := l.Close(); err != nil {
		t.Fatalf("close: %v", err)
	}

	db, err := bolt.Open(path, 0o600, nil)
	if err != nil {
		t.Fatalf("open raw db: %v", err)
	}

	err = db.Update(func(tx *bolt.Tx) error {
		return tx.DeleteBucket(ownerHistoryBucketNameBytes)
	})
	if err != nil {
		t.Fatalf("delete index bucket: %v", err)
	}

	if err := db.Close(); err != nil {
		t.Fatalf("close raw db: %v", err)
	}

	reopened, err := NewLedger(path)
	if err != nil {
		t.Fatalf("reopen ledger: %v", err)
	}

	defer reopened.Close()

	aliceHistory, err := reopened.TransferHistoryOwner(10, alice)
	if err != nil {
		t.Fatalf("alice history after backfill: %v", err)
	}

	if len(aliceHistory) != 2 || aliceHistory[0].ID != payID || aliceHistory[1].ID != mintID {
		t.Fatalf("expected alice's history newest-first, got %v", aliceHistory)
	}

	bobHistory, err := reopened.TransferHistoryOwner(10, bob)
	if err != nil {
		t.Fatalf("bob history after backfill: %v", err)
	}

	if len(bobHistory) != 1 || bobHistory[0].ID != payID {
		t.Fatalf("expected bob's payment after backfill, got %v", bobHistory)
	}
}
