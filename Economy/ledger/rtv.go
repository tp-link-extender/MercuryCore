package ledger

import (
	"bytes"
	"cmp"
	"encoding/json"
	"math"
	"slices"
	"time"

	bolt "go.etcd.io/bbolt"
)

type (
	TradeValue struct {
		ID uint32
		RTV Quantity
	}

	TradeValueRequest struct {
		ID uint32
		OriginalPrice Quantity
	}

	resaleSample struct {
		At uint64
		Price Quantity
		Pair [2]string
	}
)

const (
	baseWeight = 3
	freeSingleCopyRTV = 10
	halfLife = 90 * 24 * time.Hour
	maxSamples = 30
	rtvOffsaleCooldown = 7 * 24 * time.Hour
)

var resaleHistoryBucket = []byte("limitedResaleHistory")

func readSamples(tx *bolt.Tx, src LimitedSource) ([]resaleSample, error) {
	var sales []resaleSample

	data := tx.Bucket(resaleHistoryBucket).Get(ownerIndexPrefix(src))
	if data == nil {
		return nil, nil
	}

	err := json.Unmarshal(data, &sales)

	return sales, err
}

// The floor for free Limiteds halves each time the supply quadruples, down to 1 currency unit.
// Apply it after weighting so it does not inflate an established resale value.
func realisticTradeValue(original, supply Quantity, sales []resaleSample, now uint64) Quantity {
	scarcity := 1 / math.Sqrt(float64(max(1, supply)))

	var floor Quantity

	if original == 0 {
		floor = max(1, Quantity(math.Round(freeSingleCopyRTV*scarcity)))
	}

	// Treat the scarcity-adjusted launch price as three sales. Actual prices already reflect scarcity.
	base := float64(original) * (1 + scarcity)

	if len(sales) == 0 {
		return max(floor, Quantity(math.Round(base)))
	}

	// Limit isolated spikes until there are enough independent prices for a median.
	anchor := base

	if len(sales) >= 3 || original == 0 {
		prices := make([]Quantity, len(sales))

		for i, sale := range sales {
			prices[i] = sale.Price
		}

		slices.Sort(prices)

		anchor = float64(prices[(len(prices)-1)/2])
	}

	sum, weights := base*baseWeight, float64(baseWeight)

	for _, sale := range sales {
		age := max(now, sale.At) - sale.At
		weight := math.Exp2(-float64(age) / float64(halfLife))
		sum += weight * min(float64(sale.Price), 3*anchor)
		weights += weight
	}

	return max(floor, Quantity(math.Round(sum/weights)))
}

// Unsold stock counts until the original sale has been closed continuously for 7 days.
// Only the valuation changes. Reopening immediately counts all issued copies again.
func (l *Ledger) tradeValueSupply(tx *bolt.Tx, src LimitedSource, now int64) (Quantity, error) {
	owners := l.state.itemOwnersMany[src.Create()]
	if owners == nil {
		return 0, nil
	}

	var total Quantity
	for _, qty := range *owners {
		total += qty
	}

	unsold := (*owners)[src]
	if unsold == 0 {
		return total, nil
	}

	sale, err := loadSale(tx, src)
	if err != nil {
		return 0, err
	}

	closed, err := l.closedAt(src, sale, now)
	if err != nil {
		return 0, err
	}
	if closed > 0 && now-closed >= rtvOffsaleCooldown.Milliseconds() {
		return total - unsold, nil
	}

	return total, nil
}

func (e *Economy) TradeValues(items []TradeValueRequest) ([]TradeValue, error) {
	l := e.ledger

	l.mu.RLock()

	defer l.mu.RUnlock()

	now := time.Now()
	values := make([]TradeValue, 0, len(items))
	err := l.db.View(func(tx *bolt.Tx) error {
		for _, item := range items {
			src := LimitedSource{
				Id: item.ID,
			}
			if !l.state.isIssuedSource(src) {
				continue
			}

			supply, err := l.tradeValueSupply(tx, src, now.UnixMilli())
			if err != nil {
				return err
			}

			sales, err := readSamples(tx, src)
			if err != nil {
				return err
			}

			values = append(values, {
				ID: item.ID,
				RTV: realisticTradeValue(item.OriginalPrice, supply, sales, uint64(now.UnixNano())),
			})
		}

		return nil
	})

	return values, err
}

func saveSamples(tx *bolt.Tx, src LimitedSource, sales []resaleSample) error {
	data, err := json.Marshal(sales)
	if err != nil {
		return err
	}

	return tx.Bucket(resaleHistoryBucket).Put(ownerIndexPrefix(src), data)
}

// Keep only the latest paid sale between each pair, even when they swap roles.
func recordResale(tx *bolt.Tx, src LimitedSource, buyer, seller User, price Quantity, tid TransferID) error {
	if price == 0 {
		return nil
	}

	sales, err := readSamples(tx, src)
	if err != nil {
		return err
	}

	pair := [2]string{min(buyer.Id, seller.Id), max(buyer.Id, seller.Id)}

	for i, sale := range sales {
		if sale.Pair != pair {
			continue
		}

		if sale.At >= tid.timestamp {
			return nil
		}

		sales = slices.Delete(sales, i, i+1)

		break
	}

	sales = append(sales, {
		At: tid.timestamp,
		Price: price,
		Pair: pair,
	})

	slices.SortFunc(sales, func(a, b resaleSample) int {
		return cmp.Compare(b.At, a.At)
	})

	return saveSamples(tx, src, sales[:min(len(sales), maxSamples)])
}

// Purchase receipts identify completed resales separately from ordinary purchases and user trades.
// Build the index once, in the same transaction that creates its bucket.
func (l *Ledger) backfillResales() error {
	return l.db.Update(func(tx *bolt.Tx) error {
		if tx.Bucket(resaleHistoryBucket) != nil {
			return nil
		}

		if _, err := tx.CreateBucket(resaleHistoryBucket); err != nil {
			return err
		}

		purchases := tx.Bucket(purchaseBucketNameBytes)
		if purchases == nil {
			return nil
		}

		return purchases.ForEach(func(key, receipt []byte) error {
			reader := bytes.NewReader(key)

			if _, err := DeserialiseItem(reader); err != nil {
				return err
			}

			if !bytes.HasPrefix(key[len(key)-reader.Len():], []byte("resale:")) {
				return nil
			}

			reader.Reset(receipt)

			item, err := DeserialiseItem(reader)
			if err != nil {
				return err
			}

			src, ok := item.(LimitedSource)
			if !ok {
				return nil
			}

			price, err := DeserialiseUint64(reader)
			if err != nil {
				return err
			}

			if _, err := DeserialiseUint64(reader); err != nil {
				return err
			}

			id := receipt[len(receipt)-reader.Len():]

			row, err := decodeTransfer(id, tx.Bucket(bucketNameBytes).Get(id))
			if err != nil {
				return err
			}

			buyer, bought := row.Transfer[0].Owner.(User)
			seller, sold := row.Transfer[1].Owner.(User)

			if !bought || !sold || row.Transfer[1].Items.Many[src.Create()] != 1 {
				return nil
			}

			return recordResale(tx, src, buyer, seller, Quantity(price), row.ID)
		})
	})
}
