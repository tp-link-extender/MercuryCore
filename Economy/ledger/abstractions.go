package ledger

import (
	"errors"
	"time"
)

type (
	// Abstractions
	Economy struct {
		ledger *Ledger
		defaultCurrency Currency
		PlacePrice, GroupPrice, LimitedSourcePrice, UnlimitedSourcePrice, PackageSourcePrice, StipendAmount Quantity
		StipendTime time.Duration
	}

	// PackageComponent is something a package source can hold: either an asset source, or the source of a nested package. Both are CanOwnOne and both grant their holder the right to issue what they create, which is all the ledger needs to know to reissue a bundle.
	PackageComponent = CanOwnOne
)

const (
	PlaceLimit = 5

	// maxIdAttempts bounds the retries when a random numeric id collides with an existing source or place.
	maxIdAttempts = 10
)

var (
	ErrStipendNotReady = errors.New("stipend not available yet")
	ErrNoStock = errors.New("limited source needs a stock of at least one")
	ErrPriceOverflow = errors.New("total price overflows")
	ErrBalanceOverflow = errors.New("mint would overflow balance")
	ErrPlaceLimit = errors.New("place ownership limit reached")
	ErrEmptyPackage = errors.New("package needs at least one component")
	ErrSelfNestedPackage = errors.New("package cannot contain itself")

	// ErrUnsupportedPackageComponent is returned for a component a package can't reissue, which is anything that isn't an unlimited asset source or a nested package source.
	// Limited sources are the awkward case: their asset is CanOwnMany, so it can't travel in a One and the contents walk would drop it without a word, leaving the buyer short of what they paid for.
	ErrUnsupportedPackageComponent = errors.New("package components must be unlimited asset sources or package sources")
)

func (e *Economy) BalanceWithStipend(u User) (Quantity, time.Time) {
	e.ledger.mu.RLock()

	defer e.ledger.mu.RUnlock()

	balance := e.ledger.state.manyOf(u, e.defaultCurrency)
	last, ok := e.ledger.state.userLastStipend[u]

	if !ok {
		return balance, time.Time{}
	}

	return balance, time.Unix(0, int64(last.timestamp)).Add(e.StipendTime)
}

func (e *Economy) Inventory(o Owner) Items {
	return e.ledger.Inventory(o)
}

func (e *Economy) LimitedSources() ItemsOne {
	return e.ledger.LimitedSources()
}

func (e *Economy) OwnersMany(i CanOwnMany) OwnersMany {
	return e.ledger.OwnersMany(i)
}

func (e *Economy) CountOwnersMany(i CanOwnMany) (count int) {
	owners := e.OwnersMany(i)

	for _, qty := range owners {
		if qty > 0 {
			count++
		}
	}

	return count
}

func (e *Economy) OwnersOne(i CanOwnOne) OwnersOne {
	return e.ledger.OwnersOne(i)
}

func (e *Economy) CountOwnersOne(i CanOwnOne) int {
	return len(e.OwnersOne(i))
}

func (e *Economy) OwnsMany(o Owner, i CanOwnMany) Quantity {
	return e.ledger.OwnsMany(o, i)
}

func (e *Economy) Balance(o Owner) Quantity {
	return e.OwnsMany(o, e.defaultCurrency)
}

func (e *Economy) OwnsOne(o Owner, i CanOwnOne) bool {
	return e.ledger.OwnsOne(o, i)
}

// PackageContents returns everything a package source will hand over to a buyer: the package itself plus every asset inside it, nested packages included.
func (e *Economy) PackageContents(src PackageSource) ItemsOne {
	return e.ledger.PackageContents(src)
}

// PackageItems returns every asset that sits inside some package, across the whole ledger.
// The Site uses this to keep bundle contents out of catalog and search listings.
func (e *Economy) PackageItems() ItemsOne {
	return e.ledger.PackageItems()
}

func (e *Economy) TransferHistory(n uint32) ([]TransferWithID, error) {
	return e.ledger.TransferHistory(int(n))
}

func (e *Economy) TransferHistoryOwner(n uint32, o Owner) ([]TransferWithID, error) {
	return e.ledger.TransferHistoryOwner(int(n), o)
}

func NewEconomy(ledger *Ledger, placePrice, groupPrice, limitedSourcePrice, unlimitedSourcePrice, packageSourcePrice, stipendAmount Quantity, stipendTime time.Duration) *Economy {
	return &Economy{
		ledger: ledger,
		// default 0 currency
		PlacePrice: placePrice,
		GroupPrice: groupPrice,
		LimitedSourcePrice: limitedSourcePrice,
		UnlimitedSourcePrice: unlimitedSourcePrice,
		PackageSourcePrice: packageSourcePrice,
		StipendAmount: stipendAmount,
		StipendTime: stipendTime,
	}
}

// currencyItems builds a payment entry. Zero prices are free, and a zero-quantity entry would make the transfer invalid, so free means no currency entry at all.
func currencyItems(currency Currency, qty Quantity) ItemsMany {
	if qty == 0 {
		return nil
	}

	return ItemsMany{
		currency: qty,
	}
}
