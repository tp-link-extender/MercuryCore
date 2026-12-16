package planner

import (
	"Economy/ledger"
	"errors"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func TestPlannerDefaultsBatchSize(t *testing.T) {
	l, err := ledger.NewLedger(filepath.Join(t.TempDir(), "ledger.db"))
	if err != nil {
		t.Fatalf("create ledger: %v", err)
	}

	defer l.Close()

	if p := New(l, 0, "test"); p.batchSize != 500 {
		t.Fatalf("expected the default batch size, got %d", p.batchSize)
	}
}

// mint returns a transfer that gives a user some currency.
func mint(user string, qty ledger.Quantity) ledger.Transfer {
	return ledger.Transfer{
		{
			Owner: ledger.User{
				Id: user,
			},
		},
		{
			Items: ledger.Items{
				Many: ledger.ItemsMany{
					ledger.Currency{
						Id: 0,
					}: qty,
				},
			},
		},
	}
}

func TestPlannerBatchesAndCounts(t *testing.T) {
	l, err := ledger.NewLedger(filepath.Join(t.TempDir(), "ledger.db"))
	if err != nil {
		t.Fatalf("create ledger: %v", err)
	}

	defer l.Close()

	p := New(l, 2, "test")
	if p.batchSize != 2 {
		t.Fatalf("expected batch size 2, got %d", p.batchSize)
	}

	for range 5 {
		if err := p.Emit("currency", mint("user", 1)); err != nil {
			t.Fatalf("emit: %v", err)
		}
	}

	if p.Counts["currency"] != 5 {
		t.Fatalf("expected 5 currency transfers, got %d", p.Counts["currency"])
	}

	if p.Total() != 5 {
		t.Fatalf("expected 5 transfers in total, got %d", p.Total())
	}

	if err := p.Flush(); err != nil {
		t.Fatalf("flush: %v", err)
	}

	// Flushing again with an empty batch does nothing
	if err := p.Flush(); err != nil {
		t.Fatalf("second flush: %v", err)
	}

	history, err := l.TransferHistory(10)
	if err != nil {
		t.Fatalf("history: %v", err)
	}

	if len(history) != 5 {
		t.Fatalf("expected 5 imported transfers, got %d", len(history))
	}

	for _, transfer := range history {
		if !strings.Contains(transfer.ID.String(), "-test-") {
			t.Fatalf("expected the transfer id to use the prefix, got %s", transfer.ID)
		}
	}
}

func TestBuildKeepsLedgerAndReportsCounts(t *testing.T) {
	out := filepath.Join(t.TempDir(), "built.db")

	res, err := Build(out, 500, "test", func(p *Planner) error {
		return p.Emit("mint", mint("alice", 10))
	}, func(string) []string {
		return nil
	})
	if err != nil {
		t.Fatalf("build: %v", err)
	}

	if res.Path != out || res.Total != 1 || res.Counts["mint"] != 1 {
		t.Fatalf("unexpected result: %+v", res)
	}

	if _, err := os.Stat(out); err != nil {
		t.Fatalf("built ledger missing: %v", err)
	}
}

func TestBuildRemovesLedgerOnEmitFailure(t *testing.T) {
	out := filepath.Join(t.TempDir(), "built.db")
	boom := errors.New("boom")

	_, err := Build(out, 500, "test", func(*Planner) error {
		return boom
	}, func(string) []string {
		return nil
	})
	if err == nil {
		t.Fatal("expected the emit error")
	}

	if _, statErr := os.Stat(out); !os.IsNotExist(statErr) {
		t.Fatalf("partial ledger should be removed, stat err: %v", statErr)
	}
}

func TestBuildRemovesLedgerOnVerificationFailure(t *testing.T) {
	out := filepath.Join(t.TempDir(), "built.db")

	res, err := Build(out, 500, "test", func(*Planner) error {
		return nil
	}, func(string) []string {
		return []string{"bad"}
	})
	if err != nil {
		t.Fatalf("verification problems should not be errors: %v", err)
	}

	if len(res.Verification) != 1 {
		t.Fatalf("expected one verification problem, got %v", res.Verification)
	}

	if _, statErr := os.Stat(out); !os.IsNotExist(statErr) {
		t.Fatalf("unverified ledger should be removed, stat err: %v", statErr)
	}
}
