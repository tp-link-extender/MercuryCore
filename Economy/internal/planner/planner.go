// Package planner batches ledger imports for the prune and migrate commands.
package planner

import (
	"fmt"
	"os"
	"time"

	"Economy/ledger"
)

type (
	// Planner collects transfers and imports them in batches.
	Planner struct {
		ledger *ledger.Ledger
		base uint64
		seq int
		batchIDs []ledger.TransferID
		batchTFs []ledger.Transfer
		batchSize int
		prefix string
		// Counts holds the number of transfers emitted per category.
		Counts map[string]int
	}

	// Result is the outcome of a successful Build.
	Result struct {
		Counts map[string]int
		Path string
		Total int
		Verification []string
	}
)

// New returns a planner for a ledger, batching its imports and naming transfer IDs after prefix.
func New(l *ledger.Ledger, batchSize int, prefix string) *Planner {
	if batchSize <= 0 {
		batchSize = 500
	}

	return {
		ledger: l,
		base: uint64(time.Now().UnixNano()),
		batchSize: batchSize,
		prefix: prefix,
		Counts: make(map[string]int),
	}
}

// Flush imports any transfers collected since the last flush.
func (p *Planner) Flush() error {
	if len(p.batchTFs) == 0 {
		return nil
	}

	if err := p.ledger.Import(p.batchIDs, p.batchTFs); err != nil {
		return fmt.Errorf("import %s batch: %w", p.prefix, err)
	}

	p.batchIDs = p.batchIDs[:0]
	p.batchTFs = p.batchTFs[:0]

	return nil
}

// Emit queues a transfer, flushing once a full batch is ready.
func (p *Planner) Emit(category string, tf ledger.Transfer) error {
	p.seq++
	tid := ledger.NewTransferID(p.base+uint64(p.seq), fmt.Sprintf("%s-%d", p.prefix, p.seq))
	p.batchIDs = append(p.batchIDs, tid)
	p.batchTFs = append(p.batchTFs, tf)
	p.Counts[category]++

	if len(p.batchTFs) >= p.batchSize {
		return p.Flush()
	}

	return nil
}

func (p *Planner) RestoreLimitedMarkets(snapshots map[uint32]ledger.LimitedSnapshot) error {
	if err := p.Flush(); err != nil || len(snapshots) == 0 {
		return err
	}

	return p.ledger.RestoreLimitedMarkets(snapshots)
}

func (p *Planner) RestoreTrades(trades []ledger.Trade) error {
	return p.ledger.RestoreTrades(trades)
}

// Total returns the number of transfers emitted across every category.
func (p *Planner) Total() (total int) {
	for _, count := range p.Counts {
		total += count
	}

	return
}

// Build creates the ledger at out, emits transfers with emit, closes it,
// and checks it with verify. On failure the partial ledger is removed.
// Verification problems come back in Result (with the ledger already
// removed) instead of as err, so callers can report them their own way.
func Build(out string, batchSize int, prefix string, emit func(*Planner) error, verify func(string) []string) (Result, error) {
	l, err := ledger.NewLedger(out)
	if err != nil {
		return {}, fmt.Errorf("create ledger: %w", err)
	}

	p := New(l, batchSize, prefix)
	planErr := emit(p)
	closeErr := l.Close()

	if planErr != nil {
		os.Remove(out)
		return {}, planErr
	}

	if closeErr != nil {
		os.Remove(out)
		return {}, closeErr
	}

	res := Result{
		Counts: p.Counts,
		Path: out,
		Total: p.Total(),
	}
	res.Verification = verify(out)

	if len(res.Verification) > 0 {
		os.Remove(out)
	}

	return res, nil
}

// TempOut reserves a temporary ledger path for dry runs: it creates the
// file so the name is free, then removes it again for the ledger to take.
func TempOut(pattern string) (string, error) {
	f, err := os.CreateTemp("", pattern)
	if err != nil {
		return "", err
	}

	out := f.Name()

	f.Close()
	os.Remove(out)

	return out, nil
}
