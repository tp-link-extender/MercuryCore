package ledger

import (
	"errors"
	"fmt"
)

func (e *Economy) buyPackage(u User, src PackageSource, price Quantity, retry *purchase) (p Package, tid TransferID, err error) {
	p = src.Create()

	// Contents and the buyer's inventory are read inside the same lock that applies the transfer, so a package can't change between pricing it and selling it.
	tid, err = e.ledger.transferPurchase(retry, func(s *State) (Transfer, error) {
		contents := s.packageContents(src)
		if !packageContentsHaveAsset(contents) {
			return Transfer{}, ErrEmptyPackage
		}

		// the package itself, plus every component the buyer doesn't already have
		issued := ItemsOne{
			p: {},
		}

		for item := range contents {
			if s.ownsOne(u, item) {
				continue
			}

			issued.Add(item)
		}

		return Transfer{
			{
				Owner: u,
				Items: Items{
					Many: currencyItems(e.defaultCurrency, price),
				},
			},
			{
				Owner: src,
				Items: Items{
					One: issued,
				},
			},
		}, nil
	})
	if err != nil {
		if errors.Is(err, ErrEmptyPackage) {
			return p, TransferID{}, ErrEmptyPackage
		}

		return p, tid, fmt.Errorf("buy package transfer %v: %w", tid, err)
	}

	return p, tid, nil
}

// BuyPackage sells a package: the buyer pays once and receives the package plus everything inside it, in a single transfer.
//
// A component the buyer already owns is skipped rather than failing the whole bundle, so overlapping packages can both be bought.
func (e *Economy) BuyPackage(u User, src PackageSource, price Quantity) (Package, TransferID, error) {
	return e.buyPackage(u, src, price, nil)
}

// validatePackageComponents rejects components the contents walk can't hand over. It runs before anything is written, so a rejected component never costs the caller anything.
func validatePackageComponents(comps []PackageComponent) error {
	for _, c := range comps {
		switch c.(type) {
		case PackageSource, UnlimitedSource:
		default:
			return fmt.Errorf("%w: %v", ErrUnsupportedPackageComponent, c)
		}
	}

	return nil
}

func packageComponentItems(comps []PackageComponent) (ItemsOne, error) {
	if err := validatePackageComponents(comps); err != nil {
		return nil, err
	}

	items := make(ItemsOne, len(comps))

	for _, c := range comps {
		items.Add(c)
	}

	return items, nil
}

// AddPackageComponents moves component sources from u into an existing package source, so packages can be built up and nested. The caller has to own every source they pass in.
func (e *Economy) AddPackageComponents(u User, src PackageSource, comps []PackageComponent) ([]TransferID, error) {
	if len(comps) == 0 {
		return nil, nil
	}

	items, err := packageComponentItems(comps)
	if err != nil {
		return nil, err
	}

	for _, c := range comps {
		if c == src {
			return nil, ErrSelfNestedPackage
		}
	}

	tid, err := e.ledger.transferNew(Transfer{
		{
			Owner: u,
			Items: Items{
				One: items,
			},
		},
		{
			Owner: src,
			Items: Items{},
		},
	})
	if err != nil {
		return nil, fmt.Errorf("add package components transfer %v: %w", tid, err)
	}

	return []TransferID{tid}, nil
}

// AddPackageComponent nests one package inside another, by moving its source into the outer one.
func (e *Economy) AddPackageComponent(u User, src, inner PackageSource) ([]TransferID, error) {
	return e.AddPackageComponents(u, src, []PackageComponent{inner})
}

// createPackageSourceWithPrice mints a package source and charges price for it. A zero price is free, since currencyItems returns no currency entry at zero.
func (e *Economy) createPackageSourceWithPrice(u User, comps []PackageComponent, price Quantity) (src PackageSource, tid TransferID, err error) {
	if len(comps) == 0 {
		return src, tid, ErrEmptyPackage
	}

	items, err := packageComponentItems(comps)
	if err != nil {
		return src, tid, err
	}

	// Numeric ids are 9 digits, so a collision with an existing source is possible; retry rather than sharing the id, which would let both owners reissue the same bundle
	for range maxIdAttempts {
		src = RandPackageSource()
		handover := Transfer{
			{
				Owner: u,
				Items: Items{
					Many: currencyItems(e.defaultCurrency, price),
				},
			},
			{
				Items: Items{
					One: ItemsOne{
						src: {},
					},
				},
			},
		}
		components := Transfer{
			{
				Owner: u,
				Items: Items{
					One: items,
				},
			},
			{
				Owner: src,
				Items: Items{},
			},
		}

		var tids []TransferID

		tids, err = e.ledger.transferBatch(handover, components)
		tid = tids[0]

		if err == nil {
			return src, tid, nil
		}

		if !errors.Is(err, ErrDuplicateItemID) {
			return src, tid, fmt.Errorf("create package source transfers: %w", err)
		}
	}

	return src, tid, fmt.Errorf("create package source transfers: no unused id found after %d attempts: %w", maxIdAttempts, err)
}

// CreatePackageSource mints a package source and hands it ownership of the given component sources. The package source holding the sources (rather than the assets) is what lets it reissue the whole bundle indefinitely, because holding a source entitles its holder to issue what that source creates.
// The handover and the component transfer go in one batch, so a user who can't afford the package or doesn't own a component is charged nothing and left with nothing.
func (e *Economy) CreatePackageSource(u User, comps []PackageComponent) (src PackageSource, tid TransferID, err error) {
	return e.createPackageSourceWithPrice(u, comps, e.PackageSourcePrice)
}

// CreatePackageSourceFree mints a package source without charging the user. The caller must have authorised a staff member (permission level 3+), since the Economy has no permission model.
func (e *Economy) CreatePackageSourceFree(u User, comps []PackageComponent) (src PackageSource, tid TransferID, err error) {
	return e.createPackageSourceWithPrice(u, comps, 0)
}
