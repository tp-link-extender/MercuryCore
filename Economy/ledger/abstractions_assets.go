package ledger

import (
	"errors"
	"fmt"
	"math/bits"
	"time"
)

func (e *Economy) BuyLimitedAsset(u User, src LimitedSource, priceEach, qty Quantity) (a LimitedAsset, tid TransferID, err error) {
	a = src.Create()

	// A wrapped total would charge far less than the real price
	hi, total := bits.Mul64(uint64(priceEach), uint64(qty))
	if hi != 0 {
		return a, tid, ErrPriceOverflow
	}

	tf := Transfer{
		{
			Owner: u,
			Items: Items{
				Many: currencyItems(e.defaultCurrency, Quantity(total)),
			},
		},
		{
			Owner: src,
			Items: Items{
				Many: ItemsMany{
					a: qty,
				},
			},
		},
	}
	tid = MakeTransferID()

	if err := e.ledger.Transfer(tid, tf); err != nil {
		return a, tid, fmt.Errorf("buy limited asset transfer %v: %w", tid, err)
	}

	return a, tid, nil
}

func (e *Economy) BuyUnlimitedAsset(u User, src UnlimitedSource, price Quantity) (a UnlimitedAsset, tid TransferID, err error) {
	a = src.Create()

	// Owning the source is how creators are represented, so checking the source here would stop them from ever buying their own asset.
	// The thing that can only be owned once is the asset, and the ledger rejects a second copy under the transfer lock anyway.
	if e.OwnsOne(u, a) {
		return a, tid, fmt.Errorf("user %v already owns unlimited asset %v", u, a)
	}

	tf := Transfer{
		{
			Owner: u,
			Items: Items{
				Many: currencyItems(e.defaultCurrency, price),
			},
		},
		{
			Owner: src,
			Items: Items{
				One: ItemsOne{
					a: {},
				},
			},
		},
	}
	tid = MakeTransferID()

	if err := e.ledger.Transfer(tid, tf); err != nil {
		return a, tid, fmt.Errorf("buy unlimited asset transfer %v: %w", tid, err)
	}

	return a, tid, nil
}

func (e *Economy) CreateGroup(u User) (g Group, tid TransferID, err error) {
	g = RandGroup()
	tf := Transfer{
		{
			Owner: u,
			Items: Items{
				Many: currencyItems(e.defaultCurrency, e.GroupPrice),
			},
		},
		{
			Items: Items{
				One: ItemsOne{
					g: {},
				},
			},
		},
	}
	tid = MakeTransferID()

	if err := e.ledger.Transfer(tid, tf); err != nil {
		return g, tid, fmt.Errorf("create group transfer %v: %w", tid, err)
	}

	return g, tid, nil
}

// CreateLimitedSource mints a limited source and stocks it with qty of the asset it creates.
// The source has to go to the user while its stock has to go to the source, which needs two transfers. They are applied as one batch, so a failure in either leaves neither the charge nor the source behind.
func (e *Economy) CreateLimitedSource(u User, qty Quantity) (src LimitedSource, tid TransferID, err error) {
	if qty == 0 {
		return src, tid, ErrNoStock
	}

	// Numeric ids are 9 digits, so a collision with an existing source is possible; retry rather than sharing the id, which would let both owners sell the same stock
	for range maxIdAttempts {
		src = RandLimitedSource()
		handover := Transfer{
			{
				Owner: u,
				Items: Items{
					Many: currencyItems(e.defaultCurrency, e.LimitedSourcePrice),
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
		stock := Transfer{
			{
				Items: Items{
					Many: ItemsMany{
						src.Create(): qty,
					},
				},
			},
			{
				Owner: src,
				Items: Items{},
			},
		}
		tid = MakeTransferID()
		stockTid := MakeTransferID()

		err = e.ledger.transferBatch([]TransferID{tid, stockTid}, []Transfer{handover, stock})
		if err == nil {
			return src, tid, nil
		}

		if !errors.Is(err, ErrDuplicateItemID) {
			return src, tid, fmt.Errorf("create limited source transfers: %w", err)
		}
	}

	return src, tid, fmt.Errorf("create limited source transfers: no unused id found after %d attempts: %w", maxIdAttempts, err)
}

func (s *State) placesOf(u User) ItemsOne {
	places := make(ItemsOne)
	for item := range s.inventoryOne(u) {
		if place, ok := item.(Place); ok {
			places[place] = struct{}{}
		}
	}
	return places
}

func (e *Economy) PlaceInventory(u User) ItemsOne {
	e.ledger.mu.RLock()
	defer e.ledger.mu.RUnlock()
	return e.ledger.state.placesOf(u)
}

func (e *Economy) createPlaceAt(u User, p Place, unlimited bool) (TransferID, error) {
	tid := MakeTransferID()
	tf := Transfer{
		{Owner: u, Items: Items{Many: currencyItems(e.defaultCurrency, e.PlacePrice)}},
		{Items: Items{One: ItemsOne{p: {}}}},
	}
	return tid, e.ledger.transferWithCheck(tid, tf, func(s *State) error {
		if !unlimited && len(s.placesOf(u)) >= PlaceLimit {
			return ErrPlaceLimit
		}
		return nil
	})
}

// CreatePlaceAt charges for a place whose file and metadata the Site has already prepared.
func (e *Economy) CreatePlaceAt(u User, p Place) (TransferID, error) {
	return e.createPlaceAt(u, p, false)
}

// CreatePlaceAtUnlimited is reserved for users whose administrator status the Site has verified.
func (e *Economy) CreatePlaceAtUnlimited(u User, p Place) (TransferID, error) {
	return e.createPlaceAt(u, p, true)
}

func (e *Economy) CreatePlace(u User) (p Place, tid TransferID, err error) {
	// Numeric ids are 9 digits, so a collision with an existing place is possible; retry rather than sharing the id, which would merge both places' ownership
	for range maxIdAttempts {
		p = RandPlace()
		tid, err = e.CreatePlaceAt(u, p)
		if err == nil {
			return p, tid, nil
		}

		if !errors.Is(err, ErrDuplicateItemID) {
			return p, tid, fmt.Errorf("create place transfer %v: %w", tid, err)
		}
	}

	return p, tid, fmt.Errorf("create place transfer %v: no unused id found after %d attempts: %w", tid, maxIdAttempts, err)
}

func (e *Economy) MintCurrency(u User, qty Quantity) (tid TransferID, err error) {
	tf := Transfer{
		{
			Owner: u,
		},
		{
			Items: Items{
				Many: currencyItems(e.defaultCurrency, qty),
			},
		},
	}
	tid = MakeTransferID()

	// The overflow check runs inside the ledger lock, so two concurrent mints can't both pass it and wrap the balance.
	if err := e.ledger.transferWithCheck(tid, tf, func(s *State) error {
		// Currency is created from nothing here, so a mint that wraps around would silently destroy the recipient's balance.
		if qty > ^Quantity(0)-s.manyOf(u, e.defaultCurrency) {
			return ErrBalanceOverflow
		}

		return nil
	}); err != nil {
		if errors.Is(err, ErrBalanceOverflow) {
			return tid, ErrBalanceOverflow
		}

		return tid, fmt.Errorf("mint currency transfer %v: %w", tid, err)
	}

	return tid, nil
}

func (e *Economy) Stipend(user User) (tid TransferID, err error) {
	tf := Transfer{
		{
			Owner: user,
		},
		{
			Items: Items{
				Many: currencyItems(e.defaultCurrency, e.StipendAmount),
			},
		},
	}

	// we built the check, now test it
	if !tf.Stipend() {
		return tid, fmt.Errorf("invalid stipend transfer: %v", tf)
	}

	tid = MakeTransferID()

	// The eligibility check runs inside the ledger lock, so two simultaneous requests can't both pass it and mint two stipends.
	if err := e.ledger.transferWithCheck(tid, tf, func(s *State) error {
		if lastStipend, ok := s.userLastStipend[user]; ok && time.Since(time.Unix(0, int64(lastStipend.timestamp))) < e.StipendTime {
			return ErrStipendNotReady
		}

		if e.StipendAmount > ^Quantity(0)-s.manyOf(user, e.defaultCurrency) {
			return ErrBalanceOverflow
		}

		return nil
	}); err != nil {
		if errors.Is(err, ErrStipendNotReady) {
			return tid, ErrStipendNotReady
		}

		if errors.Is(err, ErrBalanceOverflow) {
			return tid, ErrBalanceOverflow
		}

		return tid, fmt.Errorf("stipend transfer %v: %w", tid, err)
	}

	return tid, nil
}

// createUnlimitedSourceWithPrice mints an unlimited source and charges price for it. A zero price is free, since currencyItems returns no currency entry at zero.
func (e *Economy) createUnlimitedSourceWithPrice(u User, price Quantity, tid TransferID) (src UnlimitedSource, id TransferID, err error) {
	// Numeric ids are 9 digits, so a collision with an existing source is possible; retry rather than sharing the id, which would let both owners issue the same asset
	for range maxIdAttempts {
		src = RandUnlimitedSource()
		tf := Transfer{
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
		err = e.ledger.Transfer(tid, tf)
		if err == nil {
			return src, tid, nil
		}

		if !errors.Is(err, ErrDuplicateItemID) {
			return src, tid, fmt.Errorf("create unlimited source transfer %v: %w", tid, err)
		}
	}

	return src, tid, fmt.Errorf("create unlimited source transfer %v: no unused id found after %d attempts: %w", tid, maxIdAttempts, err)
}

func (e *Economy) CreateUnlimitedSource(u User) (src UnlimitedSource, tid TransferID, err error) {
	return e.createUnlimitedSourceWithPrice(u, e.UnlimitedSourcePrice, MakeTransferID())
}

// CreateUnlimitedSourceFree creates an authorised upload without charging the user.
func (e *Economy) CreateUnlimitedSourceFree(u User) (src UnlimitedSource, tid TransferID, err error) {
	return e.createUnlimitedSourceWithPrice(u, 0, MakeTransferID())
}

// CreateModelSource recovers the original free source if the Site missed the transfer acknowledgement.
func (e *Economy) CreateModelSource(u User, started uint64, publication string) (UnlimitedSource, error) {
	tid := NewTransferID(started, "model-"+publication)
	src, _, err := e.createUnlimitedSourceWithPrice(u, 0, tid)
	if !errors.Is(err, ErrDuplicateTransferID) {
		return src, err
	}

	tf, err := e.ledger.GetTransfer(tid)
	if err != nil {
		return UnlimitedSource{}, err
	}
	if tf[0].Owner == u && len(tf[1].Items.One) == 1 {
		for item := range tf[1].Items.One {
			if original, ok := item.(UnlimitedSource); ok && e.OwnsOne(u, original) {
				return original, nil
			}
		}
	}
	return UnlimitedSource{}, ErrDuplicateTransferID
}
