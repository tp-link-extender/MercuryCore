package ledger

import (
	"errors"
	"fmt"
	"math/bits"
	"time"
)

// A component's source can belong to a package, including a package inside another package.
func (s *State) assetCreator(id uint32) (User, bool) {
	for _, source := range [...]CanOwnOne{UnlimitedSource{id}, LimitedSource{id}, PackageSource{id}} {
		owner, ok := s.sourceOwnerOf(source)
		if !ok {
			continue
		}

		seen := make(map[PackageSource]bool)
		for {
			switch current := owner.(type) {
			case User:
				return current, true
			case PackageSource:
				if seen[current] {
					return User{}, false
				}
				seen[current] = true
				owner, _ = s.sourceOwnerOf(current)
			default:
				return User{}, false
			}
		}
	}

	return User{}, false
}

// CountSales counts one copy per non-creator owner for unlimited items and packages.
// Read the creator and owners together so a package handover cannot change the result mid-query.
func (e *Economy) CountSales(item CanOwnOne) (int, error) {
	switch item.(type) {
	case UnlimitedAsset, Package:
	default:
		return 0, ErrPurchaseSource
	}

	l := e.ledger
	l.mu.RLock()
	defer l.mu.RUnlock()

	owners := l.state.itemOwnersOne[item]
	if owners == nil {
		return 0, nil
	}

	count := len(*owners)
	if creator, ok := l.state.assetCreator(item.(NumericItem).ID()); ok {
		if _, owns := (*owners)[creator]; owns {
			count--
		}
	}
	return count, nil
}

// AssetCreators resolves source owners in one snapshot, independent of who owns the copies.
func (e *Economy) AssetCreators(ids []uint32) map[uint32]string {
	creators := make(map[uint32]string, len(ids))
	e.ledger.mu.RLock()
	defer e.ledger.mu.RUnlock()
	for _, id := range ids {
		if user, ok := e.ledger.state.assetCreator(id); ok {
			creators[id] = user.Id
		}
	}
	return creators
}

func (e *Economy) MintCurrency(u User, qty Quantity) (tid TransferID, err error) {
	tf := Transfer{
		{
			Owner: u,
		},
		{
			Items: {
				Many: currencyItems(e.defaultCurrency, qty),
			},
		},
	}

	// The overflow check runs inside the ledger lock, so two concurrent mints can't both pass it and wrap the balance.
	if tid, err = e.ledger.transferWithCheck(tf, func(s *State) error {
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
			Items: {
				Many: currencyItems(e.defaultCurrency, e.StipendAmount),
			},
		},
	}
	// we built the check, now test it
	if !tf.Stipend() {
		return tid, fmt.Errorf("invalid stipend transfer: %v", tf)
	}

	// The eligibility check runs inside the ledger lock, so two simultaneous requests can't both pass it and mint two stipends.
	if tid, err = e.ledger.transferWithCheck(tf, func(s *State) error {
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

func (e *Economy) buyLimitedAsset(u User, src LimitedSource, priceEach, qty Quantity, p *purchase) (a LimitedAsset, tid TransferID, err error) {
	a = src.Create()
	// A wrapped total would charge far less than the real price
	hi, total := bits.Mul64(uint64(priceEach), uint64(qty))
	if hi != 0 {
		return a, tid, ErrPriceOverflow
	}

	tf := Transfer{
		{
			Owner: u,
			Items: {
				Many: currencyItems(e.defaultCurrency, Quantity(total)),
			},
		},
		{
			Owner: src,
			Items: {
				Many: {
					a: qty,
				},
			},
		},
	}

	if tid, err = e.ledger.transferPurchase(p, func(s *State) (Transfer, error) {
		if qty != 1 {
			return {}, ErrPurchaseQuantity
		}

		sale, err := e.ledger.readSale(src)
		if err != nil {
			return {}, err
		}

		if !sale.Open(time.Now().UnixMilli()) {
			return {}, ErrSaleClosed
		}

		// Only the original seller limits buyers to one copy. Resales transfer individual serials.
		if s.manyOf(u, a) > 0 {
			return {}, ErrLimitedOwned
		}

		return tf, nil
	}); err != nil {
		return a, tid, fmt.Errorf("buy limited asset transfer %v: %w", tid, err)
	}

	return a, tid, nil
}

func (e *Economy) BuyLimitedAsset(u User, src LimitedSource, priceEach, qty Quantity) (LimitedAsset, TransferID, error) {
	return e.buyLimitedAsset(u, src, priceEach, qty, nil)
}

func (e *Economy) buyUnlimitedAsset(u User, src UnlimitedSource, price Quantity, p *purchase) (a UnlimitedAsset, tid TransferID, err error) {
	a = src.Create()
	tf := Transfer{
		{
			Owner: u,
			Items: {
				Many: currencyItems(e.defaultCurrency, price),
			},
		},
		{
			Owner: src,
			Items: {
				One: {
					a: {},
				},
			},
		},
	}

	if tid, err = e.ledger.transferPurchase(p, func(s *State) (Transfer, error) {
		if s.ownsOne(u, a) {
			return {}, fmt.Errorf("user %v already owns unlimited asset %v", u, a)
		}

		return tf, nil
	}); err != nil {
		return a, tid, fmt.Errorf("buy unlimited asset transfer %v: %w", tid, err)
	}

	return a, tid, nil
}

func (e *Economy) BuyUnlimitedAsset(u User, src UnlimitedSource, price Quantity) (UnlimitedAsset, TransferID, error) {
	return e.buyUnlimitedAsset(u, src, price, nil)
}

// createAt charges for an item whose ID the Site chose, so its records can be prepared before the charge.
func (e *Economy) createAt(u User, item CanOwnOne, price Quantity) (TransferID, error) {
	items := ItemsOne{item: {}}
	if src, ok := item.(UnlimitedSource); ok {
		items.Add(src.Create())
	}
	return e.ledger.transferNew({
		{
			Owner: u,
			Items: {
				Many: currencyItems(e.defaultCurrency, price),
			},
		},
		{
			Items: {
				One: items,
			},
		},
	})
}

// CreateGroupAt charges for a group whose record the Site has already prepared.
func (e *Economy) CreateGroupAt(u User, g Group) (TransferID, error) {
	return e.createAt(u, g, e.GroupPrice)
}

func (e *Economy) CreateGroup(u User) (g Group, tid TransferID, err error) {
	g = RandGroup()

	if tid, err = e.CreateGroupAt(u, g); err != nil {
		return g, tid, fmt.Errorf("create group transfer %v: %w", tid, err)
	}

	return g, tid, nil
}

// Older ledgers issued the source alone. Resolve nested components through their package before granting missing copies.
func (l *Ledger) backfillCreatorCopies() error {
	var grants []Transfer
	for item := range l.state.itemOwnersOne {
		var asset CanOwnOne
		switch src := item.(type) {
		case UnlimitedSource:
			asset = src.Create()
		case PackageSource:
			asset = src.Create()
		default:
			continue
		}

		src := item.(Source)
		user, ok := l.state.assetCreator(src.ID())
		if ok && !l.state.ownsOne(user, asset) {
			grants = append(grants, creatorCopy(user, src, asset))
		}
	}

	if len(grants) == 0 {
		return nil
	}
	_, err := l.transferBatch(grants...)
	return err
}

func creatorCopy(u User, src Owner, asset CanOwnOne) Transfer {
	return {
		{Owner: u},
		{Owner: src, Items: {One: {asset: {}}}},
	}
}

// CreateUnlimitedSourceAt charges for a source whose asset the Site has already prepared.
func (e *Economy) CreateUnlimitedSourceAt(u User, src UnlimitedSource) (TransferID, error) {
	return e.createAt(u, src, e.UnlimitedSourcePrice)
}

func (e *Economy) createLimitedSource(u User, qty, price Quantity, sale *LimitedSale) (src LimitedSource, tid TransferID, err error) {
	if qty == 0 {
		return src, tid, ErrNoStock
	}

	// Numeric ids are 9 digits, so a collision with an existing source is possible; retry rather than sharing the id, which would let both owners sell the same stock
	for range maxIdAttempts {
		src = RandLimitedSource()
		handover := Transfer{
			{
				Owner: u,
				Items: {
					Many: currencyItems(e.defaultCurrency, price),
				},
			},
			{
				Items: {
					One: {
						src: {},
					},
				},
			},
		}

		var tids []TransferID

		l := e.ledger

		l.mu.Lock()

		tids, err = l.commitBatchLocked(sale.writer(src), handover, mintCopies(src, qty))

		l.mu.Unlock()

		tid = tids[0]

		if err == nil {
			return src, tid, nil
		}

		if !errors.Is(err, ErrDuplicateItemID) {
			return src, tid, fmt.Errorf("create limited source transfers: %w", err)
		}
	}

	return src, tid, fmt.Errorf("create limited source transfers: no unused id found after %d attempts: %w", maxIdAttempts, err)
}

// CreateLimitedSource mints a limited source and stocks it with qty of the asset it creates.
// The source has to go to the user while its stock has to go to the source, which needs two transfers. They are applied as one batch, so a failure in either leaves neither the charge nor the source behind.
func (e *Economy) CreateLimitedSource(u User, qty Quantity) (LimitedSource, TransferID, error) {
	return e.createLimitedSource(u, qty, e.LimitedSourcePrice, nil)
}

// createUnlimitedSourceWithPrice mints an unlimited source and charges price for it. A zero price is free, since currencyItems returns no currency entry at zero.
func (e *Economy) createUnlimitedSourceWithPrice(u User, price Quantity, apply func(Transfer) (TransferID, error)) (src UnlimitedSource, tid TransferID, err error) {
	// Numeric ids are 9 digits, so a collision with an existing source is possible; retry rather than sharing the id, which would let both owners issue the same asset
	for range maxIdAttempts {
		src = RandUnlimitedSource()
		tid, err = apply(Transfer{
			{Owner: u, Items: {Many: currencyItems(e.defaultCurrency, price)}},
			{Items: {One: {src: {}, src.Create(): {}}}},
		})
		if err == nil {
			return src, tid, nil
		}

		if !errors.Is(err, ErrDuplicateItemID) {
			return src, tid, fmt.Errorf("create unlimited source transfer %v: %w", tid, err)
		}
	}

	return src, tid, fmt.Errorf("create unlimited source transfer %v: no unused id found after %d attempts: %w", tid, maxIdAttempts, err)
}

// CreateModelSource recovers the original free source if the Site missed the transfer acknowledgement.
func (e *Economy) CreateModelSource(u User, started uint64, publication string) (UnlimitedSource, error) {
	tid := NewTransferID(started, "model-"+publication)
	src, _, err := e.createUnlimitedSourceWithPrice(u, 0, func(tf Transfer) (TransferID, error) {
		return tid, e.ledger.Transfer(tid, tf)
	})

	if !errors.Is(err, ErrDuplicateTransferID) {
		return src, err
	}

	tf, err := e.ledger.GetTransfer(tid)
	if err != nil {
		return {}, err
	}

	if tf[0].Owner == u {
		for item := range tf[1].Items.One {
			if original, ok := item.(UnlimitedSource); ok && e.OwnsOne(u, original) {
				return original, nil
			}
		}
	}

	return {}, ErrDuplicateTransferID
}

func (e *Economy) CreateUnlimitedSource(u User) (src UnlimitedSource, tid TransferID, err error) {
	return e.createUnlimitedSourceWithPrice(u, e.UnlimitedSourcePrice, e.ledger.transferNew)
}

// CreateUnlimitedSourceFree creates an authorised upload without charging the user.
func (e *Economy) CreateUnlimitedSourceFree(u User) (src UnlimitedSource, tid TransferID, err error) {
	return e.createUnlimitedSourceWithPrice(u, 0, e.ledger.transferNew)
}

func (s *State) placesOf(u User) ItemsOne {
	places := make(ItemsOne)

	for item := range s.inventoryOne(u) {
		if place, ok := item.(Place); ok {
			places[place] = {}
		}
	}

	return places
}

func (e *Economy) PlaceInventory(u User) ItemsOne {
	e.ledger.mu.RLock()

	defer e.ledger.mu.RUnlock()

	return e.ledger.state.placesOf(u)
}

func (e *Economy) createPlaceAt(u User, p Place, price Quantity, limit int) (TransferID, error) {
	tf := Transfer{
		{
			Owner: u,
			Items: {
				Many: currencyItems(e.defaultCurrency, price),
			},
		},
		{
			Items: {
				One: {
					p: {},
				},
			},
		},
	}

	return e.ledger.transferWithCheck(tf, func(s *State) error {
		if limit > 0 && len(s.placesOf(u)) >= limit {
			return ErrPlaceLimit
		}

		return nil
	})
}

// CreateStarterPlace grants the first place during registration.
func (e *Economy) CreateStarterPlace(u User, p Place) (TransferID, error) {
	return e.createPlaceAt(u, p, 0, 1)
}

// CreatePlaceAt charges for a place whose file and metadata the Site has already prepared.
func (e *Economy) CreatePlaceAt(u User, p Place) (TransferID, error) {
	return e.createPlaceAt(u, p, e.PlacePrice, PlaceLimit)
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

// CreatePlaceAtUnlimited is reserved for users whose administrator status the Site has verified.
func (e *Economy) CreatePlaceAtUnlimited(u User, p Place) (TransferID, error) {
	return e.createPlaceAt(u, p, e.PlacePrice, 0)
}
