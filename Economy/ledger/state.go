package ledger

import (
	"errors"
	"fmt"
	"maps"
)

type State struct {
	pending map[string]Trade
	ownerItems map[Owner]*Items
	itemOwnersOne map[CanOwnOne]*OwnersOne
	itemOwnersMany map[CanOwnMany]*OwnersMany
	userLastStipend map[User]TransferID
	// lastTimestamp is the newest timestamp in the ledger, which the next transfer ID has to come after.
	lastTimestamp uint64
}

var ErrInsufficientQuantity = errors.New("insufficient quantity")

// duplicateMint reports whether t mints a one-per-owner item whose id already has an owner entry.
// Two records with the same id would share an inventory and ownership index, so one could be sold twice or credited to the wrong owner.
// Live transfers reject this; replaying existing history stays permissive, so a ledger written before the check still loads.
func (s *State) duplicateMint(t Transfer) error {
	minted := make(map[uint32]bool)

	for _, send := range t {
		if send.Owner != nil {
			continue
		}

		for item := range send.Items.One {
			if _, exists := s.itemOwnersOne[item]; exists {
				return fmt.Errorf("%w: %v", ErrDuplicateItemID, item)
			}

			// The Site uses a single asset ID across all 3 source types.
			src, ok := item.(Source)
			if !ok {
				continue
			}

			id := src.ID()
			if minted[id] || s.itemOwnersOne[LimitedSource{id}] != nil || s.itemOwnersOne[UnlimitedSource{id}] != nil || s.itemOwnersOne[PackageSource{id}] != nil {
				return fmt.Errorf("%w: %v", ErrDuplicateItemID, item)
			}

			minted[id] = true
		}
	}

	return nil
}

func (s *State) getInventory(id Owner) *Items {
	inv, ok := s.ownerItems[id]
	if !ok {
		inv = {}
		s.ownerItems[id] = inv

		return inv
	}

	for i, qty := range inv.Many {
		if qty == 0 {
			delete(inv.Many, i)
		}
	}

	s.ownerItems[id] = inv

	return inv
}

func (s *State) getOwnersMany(i CanOwnMany) *OwnersMany {
	om, ok := s.itemOwnersMany[i]
	if !ok {
		om = {}
		s.itemOwnersMany[i] = om
	}

	return om
}

func (s *State) getOwnersOne(i CanOwnOne) *OwnersOne {
	oo, ok := s.itemOwnersOne[i]
	if !ok {
		oo = {}
		s.itemOwnersOne[i] = oo
	}

	return oo
}

func (s *State) addToSourceOwner(src CanOwnOne, i CanOwnMany, qty Quantity) {
	// add currency to to source owner
	var o Owner

	for oo := range *s.getOwnersOne(src) {
		o = oo
		break
	}

	rdst := s.getInventory(o)

	rdst.Many.Add(i, qty)

	oMany := s.getOwnersMany(i)

	oMany.Add(o, qty)
}

// ⚠️ DANGEROUS!! ⚠️ Make sure you've called CanApply first!
func (s *State) ForceApply(t Transfer) {
	sale := t.Sale()

	for i, send := range t {
		if send.Owner != nil {
			src := s.getInventory(send.Owner)

			for item := range send.Items.One {
				delete(src.One, item)

				oOne := s.getOwnersOne(item)

				delete(*oOne, send.Owner)
			}

			for item, qty := range send.Items.Many {
				src.Many[item] -= qty
				oMany := s.getOwnersMany(item)
				(*oMany)[send.Owner] -= qty
			}
		}

		other := t[1-i]
		if other.Owner == nil {
			// nil user, we need not send anything to them
			continue
		}

		dst := s.getInventory(other.Owner)

		// fmt.Printf("Starting inventory for %v: %v\n", other.Owner, dst)
		for item := range send.Items.One {
			dst.One.Add(item)

			oOne := s.getOwnersOne(item)

			oOne.Add(other.Owner)
		}

		for item, qty := range send.Items.Many {
			// on a sale, currency is the payment rather than the goods, so it belongs to whoever owns the source
			if _, isCurrency := item.(Currency); sale && isCurrency {
				if src, ok := other.Owner.(CanOwnOne); ok {
					s.addToSourceOwner(src, item, qty)
					continue
				}
			}

			dst.Many.Add(item, qty)

			oMany := s.getOwnersMany(item)

			oMany.Add(other.Owner, qty)
		}
		// fmt.Printf("Ending inventory for %v: %v\n", other.Owner, dst)
		// fmt.Printf("Ending inventory for %v: %v\n", other.Owner, s.getInventory(other.Owner))
	}
}

// inventoryOne is the read-only counterpart to getInventory, used while walking package contents.
func (s *State) inventoryOne(id Owner) ItemsOne {
	inv, ok := s.ownerItems[id]
	if !ok {
		return nil
	}

	return inv.One
}

func (s *State) collectPackageContents(src Source, into ItemsOne, seen map[Source]struct{}) {
	if _, ok := seen[src]; ok {
		return
	}

	seen[src] = {}

	// a source always hands over the item it creates
	switch src := src.(type) {
	case LimitedSource:
		return // limited assets are CanOwnMany, so they can't go in a One
	case UnlimitedSource:
		into.Add(src.Create())
	case PackageSource:
		into.Add(src.Create())
	}

	for item := range s.inventoryOne(src) {
		switch item := item.(type) {
		case Source:
			s.collectPackageContents(item, into, seen)
		}
	}
}

// isIssuedSource reports whether a source has ever been handed to an owner.
// Sources are only created by paying for them, so an unowned source ID must never be able to issue anything.
func (s *State) isIssuedSource(src Source) bool {
	coo, ok := src.(CanOwnOne)
	if !ok {
		return false
	}

	owners, ok := s.itemOwnersOne[coo]

	return ok && len(*owners) > 0
}

// manyOf reads an owner's quantity without creating or cleaning an inventory entry, so validation never mutates the live state.
func (s *State) manyOf(o Owner, i CanOwnMany) Quantity {
	inv, ok := s.ownerItems[o]
	if !ok {
		return 0
	}

	return inv.Many[i]
}

func (s *State) ownsOne(o Owner, i CanOwnOne) bool {
	inv, ok := s.ownerItems[o]
	if !ok {
		return false
	}

	_, ok = inv.One[i]

	return ok
}

// packageContents returns everything a source will hand over to a buyer: the item it creates, the assets of every source it holds, and the contents of any package sources it holds, recursively. Cycles are guarded against so a package can't contain itself by way of a longer loop.
func (s *State) packageContents(src Source) ItemsOne {
	contents := ItemsOne{}

	s.collectPackageContents(src, contents, make(map[Source]struct{}))

	return contents
}

// PackageItems returns every asset that is inside some package, across every package in the ledger.
// The Site uses this to keep bundle contents out of catalog and search results, which used to be done by checking for a packageItem relation in the database.
//
// The lookup walks each package source rather than the ownership index: handing a component's source to a package source moves the source, not the asset, so nothing about the asset itself records that it belongs to a bundle.
func (s *State) PackageItems() ItemsOne {
	items := ItemsOne{}

	for owner := range s.ownerItems {
		ps, ok := owner.(PackageSource)
		if !ok {
			continue
		}

		for item := range s.packageContents(ps) {
			// the package itself is for sale, so it's not one of its own contents
			if item == ps.Create() {
				continue
			}

			items.Add(item)
		}
	}

	return items
}

// issuable returns the items o may issue without holding them.
// Only sources that have actually been issued can do so, and holding a source entitles its holder to issue what that source creates - including, for a nested package, everything inside it.
// Only assets are covered, because they're the only items that can be owned one-per-person; places and groups must always be held.
func (s *State) issuable(o Owner) ItemsOne {
	src, ok := o.(Source)
	if !ok || !s.isIssuedSource(src) {
		return nil
	}

	return s.packageContents(src)
}

// recordTimestamp notes the timestamp of an applied transfer. An imported or recovered ID can be older than the newest one.
func (s *State) recordTimestamp(tid TransferID) {
	s.lastTimestamp = max(s.lastTimestamp, tid.timestamp)
}

// The snapshot methods below are read-only: they never create or clean entries, so callers can hold a read lock while using them.
// They copy the maps so callers never see a map being mutated by a later transfer.
func (s *State) snapshotInventory(id Owner) Items {
	inv, ok := s.ownerItems[id]
	if !ok {
		return {}
	}

	return inv.cloneNonZero()
}

// sourceOwnerOf returns the current owner of a source without mutating anything, for validation.
func (s *State) sourceOwnerOf(src CanOwnOne) (Owner, bool) {
	oo, ok := s.itemOwnersOne[src]
	if !ok {
		return nil, false
	}

	for o := range *oo {
		return o, true
	}

	return nil, false
}

func (s State) CanApply(t Transfer) error {
	if err := t.Valid(); err != nil {
		return fmt.Errorf("invalid transfer: %w", err)
	}

	var errs []error

	for i, send := range t {
		if send.Items.IsEmpty() {
			continue
		}

		// Found once for each sender, as walking a package's contents again for every item it sells takes quadratic time under the ledger lock
		var issuable ItemsOne

		if len(send.Items.One) > 0 {
			issuable = s.issuable(send.Owner)
		}

		for coo := range send.Items.One {
			// a source can issue what it's entitled to issue without holding it
			if send.Owner != nil && !issuable.Has(coo) && !s.ownsOne(send.Owner, coo) {
				errs = append(errs, fmt.Errorf("item %v not owned by user %s", coo, send.Owner))
			}

			// check for non-fungible item duplication
			if s.ownsOne(t[1-i].Owner, coo) {
				errs = append(errs, fmt.Errorf("item %v already owned by user %s", coo, t[1-i].Owner))
			}
		}

		for com, qty := range send.Items.Many {
			if user, ok := send.Owner.(User); ok && com == (Currency{}) && len(s.pending) != 0 {
				if available := s.spendable(user, ""); available < s.manyOf(user, com) && qty >= available {
					return ErrTradeFunds
				}
			}

			if send.Owner != nil && s.manyOf(send.Owner, com) < qty {
				errs = append(errs, fmt.Errorf("%w of item %v for user %s", ErrInsufficientQuantity, com, send.Owner))
			}
		}

		// the receiving side must not wrap either, including the owner a sale pays via its source
		recipient := t[1-i].Owner
		if recipient == nil {
			continue
		}

		sale := t.Sale()

		for com, qty := range send.Items.Many {
			dest := recipient

			if _, isCurrency := com.(Currency); sale && isCurrency {
				if src, ok := recipient.(CanOwnOne); ok {
					owner, ok := s.sourceOwnerOf(src)
					if !ok {
						continue
					}

					dest = owner
				}
			}

			if dest == send.Owner {
				continue
			}

			if qty > ^Quantity(0)-s.manyOf(dest, com) {
				errs = append(errs, fmt.Errorf("item %v would overflow the balance of user %s", com, dest))
			}
		}
	}

	if len(errs) > 0 {
		return errors.Join(errs...)
	}

	return nil
}

func (s *State) updateStipend(tid TransferID, t Transfer) {
	for _, send := range t {
		user, ok := send.Owner.(User)
		if !ok {
			continue
		}

		s.userLastStipend[user] = tid

		return
	}
}

// commit applies a validated transfer, along with what is remembered about its ID.
func (s *State) commit(tid TransferID, t Transfer) {
	if t.Stipend() {
		s.updateStipend(tid, t)
	}

	s.recordTimestamp(tid)
	s.ForceApply(t)
}

// tryApply validates and applies a transfer.
func (s *State) tryApply(tid TransferID, t Transfer) error {
	if err := s.CanApply(t); err != nil {
		return err
	}

	s.commit(tid, t)

	return nil
}

func makeState() State {
	return {
		pending: make(map[string]Trade),
		ownerItems: make(map[Owner]*Items),
		itemOwnersOne: make(map[CanOwnOne]*OwnersOne),
		itemOwnersMany: make(map[CanOwnMany]*OwnersMany),
		userLastStipend: make(map[User]TransferID),
	}
}

// clone makes a deep enough copy to validate a batch of transfers without touching live state.
func (s *State) clone() State {
	out := makeState()
	out.pending = s.pending

	for o, inv := range s.ownerItems {
		c := inv.clone()
		out.ownerItems[o] = &c
	}

	for i, oo := range s.itemOwnersOne {
		c := oo.clone()
		out.itemOwnersOne[i] = &c
	}

	for i, om := range s.itemOwnersMany {
		c := om.clone()
		out.itemOwnersMany[i] = &c
	}

	maps.Copy(out.userLastStipend, s.userLastStipend)

	return out
}

func (s *State) snapshotOwnersMany(i CanOwnMany) OwnersMany {
	om, ok := s.itemOwnersMany[i]
	if !ok {
		return {}
	}

	return om.clone()
}

func (s *State) snapshotOwnersOne(i CanOwnOne) OwnersOne {
	oo, ok := s.itemOwnersOne[i]
	if !ok {
		return {}
	}

	return oo.clone()
}

// packageContentsHaveAsset reports whether a package hands over anything besides package items.
// A package that only contains itself and nested empty packages has nothing to sell.
func packageContentsHaveAsset(contents ItemsOne) bool {
	for item := range contents {
		if _, isPackage := item.(Package); !isPackage {
			return true
		}
	}

	return false
}
