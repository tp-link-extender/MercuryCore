// Package planner batches ledger imports for the prune and migrate commands.
package planner

import (
	"Economy/ledger"
	"fmt"
	"time"
)

// Planner collects transfers and imports them in batches.
type Planner struct {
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

// New returns a planner for a ledger, batching its imports and naming transfer IDs after prefix.
func New(l *ledger.Ledger, batchSize int, prefix string) *Planner {
	if batchSize <= 0 {
		batchSize = 500
	}

	return &Planner{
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

// Total returns the number of transfers emitted across every category.
func (p *Planner) Total() (total int) {
	for _, count := range p.Counts {
		total += count
	}

	return
}
