package ledger

import (
	"bytes"
	"errors"
	"fmt"
	"maps"
	"sync"
	"time"

	bolt "go.etcd.io/bbolt"
)

type (
	State struct {
		ownerItems map[Owner]*Items
		itemOwnersOne map[CanOwnOne]*OwnersOne
		itemOwnersMany map[CanOwnMany]*OwnersMany
		userLastStipend map[User]TransferID
		// lastTimestamp is the newest timestamp in the ledger, which the next transfer ID has to come after.
		lastTimestamp uint64
	}

	Ledger struct {
		// mu guards state. Transfers hold the write lock for the whole check, persist and apply sequence, so no two transfers can validate against the same state.
		mu sync.RWMutex
		db *bolt.DB
		state State
	}
)

const bucketName = "ledger"

var bucketNameBytes = []byte(bucketName)

// ownerHistoryBucketName indexes transfers by owner (serialised owner,
// then transfer ID) so per-owner history does not scan every transfer.
const ownerHistoryBucketName = "ownerHistory"

var ownerHistoryBucketNameBytes = []byte(ownerHistoryBucketName)

// ownerIndexPrefix returns the index key prefix for an owner: their
// serialised item bytes, which sort before every transfer ID suffix.
func ownerIndexPrefix(o Owner) []byte {
	buf := &bytes.Buffer{}

	SerialiseItem(o, buf)

	return buf.Bytes()
}

// indexTransfer records a persisted transfer under each of its owners.
func indexTransfer(tx *bolt.Tx, tid TransferID, t Transfer) error {
	bucket, err := tx.CreateBucketIfNotExists(ownerHistoryBucketNameBytes)
	if err != nil {
		return fmt.Errorf("create owner history bucket: %w", err)
	}

	for _, s := range t {
		if s.Owner == nil {
			continue
		}

		key := append(ownerIndexPrefix(s.Owner), tid.Serialise()...)
		if err := bucket.Put(key, []byte{1}); err != nil {
			return fmt.Errorf("put owner history entry: %w", err)
		}
	}

	return nil
}

// AllManyItems returns a copy of every many-per-owner item and its owner quantities.
// It is read-only and intended for administrative snapshots.
func (l *Ledger) AllManyItems() map[CanOwnMany]OwnersMany {
	l.mu.RLock()

	defer l.mu.RUnlock()

	out := make(map[CanOwnMany]OwnersMany, len(l.state.itemOwnersMany))

	for item, owners := range l.state.itemOwnersMany {
		out[item] = owners.clone()
	}

	return out
}

// AllOneItems returns a copy of every one-per-owner item that currently has at least one owner.
// It is read-only and intended for administrative snapshots.
func (l *Ledger) AllOneItems() map[CanOwnOne]OwnersOne {
	l.mu.RLock()

	defer l.mu.RUnlock()

	out := make(map[CanOwnOne]OwnersOne, len(l.state.itemOwnersOne))

	for item, owners := range l.state.itemOwnersOne {
		out[item] = owners.clone()
	}

	return out
}

func (l *Ledger) Close() error {
	l.mu.Lock()

	defer l.mu.Unlock()

	l.state = State{}

	return l.db.Close()
}

func (l *Ledger) GetTransfer(tid TransferID) (t Transfer, err error) {
	return t, l.db.View(func(tx *bolt.Tx) error {
		bucket := tx.Bucket(bucketNameBytes)
		if bucket == nil {
			return nil
		}

		v := bucket.Get(tid.Serialise())
		if v == nil {
			return nil
		}

		var err2 error

		t, err2 = DeserialiseTransfer(bytes.NewReader(v))
		if err2 != nil {
			return fmt.Errorf("decode transfer: %w", err2)
		}

		return nil
	})
}

func (l *Ledger) GetUserLastStipend(u User) (TransferID, bool) {
	l.mu.RLock()

	defer l.mu.RUnlock()

	tid, ok := l.state.userLastStipend[u]

	return tid, ok
}

func (l *Ledger) OwnsMany(o Owner, i CanOwnMany) Quantity {
	l.mu.RLock()

	defer l.mu.RUnlock()

	inv, ok := l.state.ownerItems[o]
	if !ok {
		return 0
	}

	return inv.Many[i]
}

func (l *Ledger) transferHistory(n int, keep func(Transfer) bool) (twids []TransferWithID, err error) {
	// funky return ordering
	return twids, l.db.View(func(tx *bolt.Tx) error {
		bucket := tx.Bucket(bucketNameBytes)
		if bucket == nil {
			return nil // no transfers
		}

		c := bucket.Cursor()

		for k, v := c.Last(); v != nil && len(twids) < n; k, v = c.Prev() {
			t, err := DeserialiseTransfer(bytes.NewReader(v))
			if err != nil {
				return fmt.Errorf("decode transfer: %w", err)
			}

			if keep != nil && !keep(t) {
				continue
			}

			id, err := DeserialiseTransferID(k)
			if err != nil {
				return fmt.Errorf("decode transfer ID: %w", err)
			}

			twids = append(twids, TransferWithID{
				ID: id,
				Transfer: t,
			})
		}

		return nil
	})
}

func (l *Ledger) TransferHistory(n int) (twids []TransferWithID, err error) {
	return l.transferHistory(n, nil)
}

func (l *Ledger) TransferHistoryOwner(n int, o Owner) (twids []TransferWithID, err error) {
	if n <= 0 {
		return nil, nil
	}

	prefix := ownerIndexPrefix(o)

	return twids, l.db.View(func(tx *bolt.Tx) error {
		index := tx.Bucket(ownerHistoryBucketNameBytes)
		bucket := tx.Bucket(bucketNameBytes)
		if index == nil || bucket == nil {
			return nil
		}

		// Seek past the end of this owner's key range (transfer IDs are at
		// most 8+255 bytes, so 512 bytes of 0xFF clears them), then walk
		// backwards collecting the newest n entries.
		seek := append(append([]byte{}, prefix...), bytes.Repeat([]byte{0xFF}, 512)...)
		c := index.Cursor()
		c.Seek(seek)

		for len(twids) < n {
			k, _ := c.Prev()
			if k == nil || !bytes.HasPrefix(k, prefix) {
				break
			}

			tidBytes := k[len(prefix):]
			v := bucket.Get(tidBytes)
			if v == nil {
				continue
			}

			t, err := DeserialiseTransfer(bytes.NewReader(v))
			if err != nil {
				return fmt.Errorf("decode transfer: %w", err)
			}

			id, err := DeserialiseTransferID(tidBytes)
			if err != nil {
				return fmt.Errorf("decode transfer ID: %w", err)
			}

			twids = append(twids, TransferWithID{
				ID: id,
				Transfer: t,
			})
		}

		return nil
	})
}

func (s *State) getInventory(id Owner) *Items {
	inv, ok := s.ownerItems[id]
	if !ok {
		inv = &Items{}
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
		om = &OwnersMany{}
		s.itemOwnersMany[i] = om
	}

	return om
}

func (s *State) getOwnersOne(i CanOwnOne) *OwnersOne {
	oo, ok := s.itemOwnersOne[i]
	if !ok {
		oo = &OwnersOne{}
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

	seen[src] = struct{}{}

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

func (s *State) ownsOne(o Owner, i CanOwnOne) bool {
	inv, ok := s.ownerItems[o]
	if !ok {
		return false
	}

	_, ok = inv.One[i]

	return ok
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

// manyOf reads an owner's quantity without creating or cleaning an inventory entry, so validation never mutates the live state.
func (s *State) manyOf(o Owner, i CanOwnMany) Quantity {
	inv, ok := s.ownerItems[o]
	if !ok {
		return 0
	}

	return inv.Many[i]
}

func (l *Ledger) OwnsOne(o Owner, i CanOwnOne) bool {
	l.mu.RLock()

	defer l.mu.RUnlock()

	return l.state.ownsOne(o, i)
}

// packageContents returns everything a source will hand over to a buyer: the item it creates, the assets of every source it holds, and the contents of any package sources it holds, recursively. Cycles are guarded against so a package can't contain itself by way of a longer loop.
func (s *State) packageContents(src Source) ItemsOne {
	contents := ItemsOne{}

	s.collectPackageContents(src, contents, make(map[Source]struct{}))

	return contents
}

func (l *Ledger) PackageContents(src PackageSource) ItemsOne {
	l.mu.RLock()

	defer l.mu.RUnlock()

	return l.state.packageContents(src)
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

func (l *Ledger) PackageItems() ItemsOne {
	l.mu.RLock()

	defer l.mu.RUnlock()

	return l.state.PackageItems()
}

// LimitedSources includes sold-out sources, whose owners still hold the source.
func (l *Ledger) LimitedSources() ItemsOne {
	l.mu.RLock()
	defer l.mu.RUnlock()

	items := ItemsOne{}
	for item, owners := range l.state.itemOwnersOne {
		if src, ok := item.(LimitedSource); ok && len(*owners) > 0 {
			items.Add(src)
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

// duplicateMint reports whether t mints a one-per-owner item whose id already has an owner entry.
// Two records with the same id would share an inventory and ownership index, so one could be sold twice or credited to the wrong owner.
// Live transfers reject this; replaying existing history stays permissive, so a ledger written before the check still loads.
func (s *State) duplicateMint(t Transfer) error {
	for _, send := range t {
		if send.Owner != nil {
			continue
		}

		for item := range send.Items.One {
			if _, exists := s.itemOwnersOne[item]; exists {
				return fmt.Errorf("%w: %v", ErrDuplicateItemID, item)
			}
		}
	}

	return nil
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
			if send.Owner != nil && s.manyOf(send.Owner, com) < qty {
				errs = append(errs, fmt.Errorf("insufficient quantity of item %v for user %s", com, send.Owner))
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

func (s *State) tryApply(t Transfer) error {
	if err := s.CanApply(t); err != nil {
		return err
	}

	s.ForceApply(t)

	return nil
}

// The snapshot methods below are read-only: they never create or clean entries, so callers can hold a read lock while using them.
// They copy the maps so callers never see a map being mutated by a later transfer.

func (s *State) snapshotInventory(id Owner) Items {
	inv, ok := s.ownerItems[id]
	if !ok {
		return Items{}
	}

	return inv.cloneNonZero()
}

func (l *Ledger) Inventory(id Owner) Items {
	l.mu.RLock()

	defer l.mu.RUnlock()

	return l.state.snapshotInventory(id)
}

func (s *State) snapshotOwnersMany(i CanOwnMany) OwnersMany {
	om, ok := s.itemOwnersMany[i]
	if !ok {
		return OwnersMany{}
	}

	return om.clone()
}

func (l *Ledger) OwnersMany(i CanOwnMany) OwnersMany {
	l.mu.RLock()

	defer l.mu.RUnlock()

	return l.state.snapshotOwnersMany(i)
}

func (s *State) snapshotOwnersOne(i CanOwnOne) OwnersOne {
	oo, ok := s.itemOwnersOne[i]
	if !ok {
		return OwnersOne{}
	}

	return oo.clone()
}

func (l *Ledger) OwnersOne(i CanOwnOne) OwnersOne {
	l.mu.RLock()

	defer l.mu.RUnlock()

	return l.state.snapshotOwnersOne(i)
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

// recordTimestamp notes the timestamp of an applied transfer. An imported or recovered ID can be older than the newest one.
func (s *State) recordTimestamp(tid TransferID) {
	s.lastTimestamp = max(s.lastTimestamp, tid.timestamp)
}

// nextTransferID returns an ID which sorts after every transfer in the ledger. The caller must hold l.mu until the transfer is applied.
// Transfers are replayed in ID order when the ledger is opened, so an ID made outside the lock, or after the clock steps back, could put a payment before the income it spends and leave the ledger unable to load.
func (l *Ledger) nextTransferID() TransferID {
	tid := MakeTransferID()
	tid.timestamp = max(tid.timestamp, l.state.lastTimestamp+1)

	return tid
}

// applyLocked validates, persists and applies a transfer, along with the key of the purchase it completes, if any. The caller must hold l.mu.
func (l *Ledger) applyLocked(tid TransferID, t Transfer, p *purchase) error {
	if err := l.state.duplicateMint(t); err != nil {
		return fmt.Errorf("validate transfer: %w", err)
	}

	// Process the transfer
	if err := l.state.CanApply(t); err != nil {
		return fmt.Errorf("validate transfer: %w", err)
	}

	// Append the transfer to the database
	err := l.db.Update(func(tx *bolt.Tx) error {
		bucket, err := tx.CreateBucketIfNotExists(bucketNameBytes)
		if err != nil {
			return fmt.Errorf("create bucket: %w", err)
		}

		key := tid.Serialise()

		// The key is the idempotency guard: reapplying a transfer ID must fail rather than overwrite the stored transfer and apply its effects twice.
		if bucket.Get(key) != nil {
			return fmt.Errorf("%w: %v", ErrDuplicateTransferID, tid)
		}

		buf := &bytes.Buffer{}

		if err := t.Serialise(buf); err != nil {
			return fmt.Errorf("serialise transfer: %w", err)
		}

		if err := bucket.Put(key, buf.Bytes()); err != nil {
			return fmt.Errorf("put transfer: %w", err)
		}

		if err := indexTransfer(tx, tid, t); err != nil {
			return err
		}

		if p != nil {
			return p.record(tx, tid)
		}

		return nil
	})
	if err != nil {
		return fmt.Errorf("append transfer to db: %w", err)
	}

	if t.Stipend() {
		l.state.updateStipend(tid, t)
	}

	l.state.recordTimestamp(tid)

	// Apply the transfer to the in-memory state
	l.state.ForceApply(t)

	return nil
}

// transferPrepared builds the transfer inside the lock, so anything read from state to build it can't change before it is applied.
// prepare must only use the State it is given, not call back into Ledger methods that take the lock.
func (l *Ledger) transferPrepared(prepare func(*State) (Transfer, error)) (TransferID, error) {
	return l.transferPurchase(nil, prepare)
}

// transferWithCheck locks the ledger, runs check against the current state, then validates, persists and applies the transfer.
// Keeping the check inside the lock is what stops two concurrent requests from both acting on the same pre-transfer state.
func (l *Ledger) transferWithCheck(t Transfer, check func(*State) error) (TransferID, error) {
	return l.transferPrepared(func(s *State) (Transfer, error) {
		return t, check(s)
	})
}

// transferNew applies a transfer under a new ID.
func (l *Ledger) transferNew(t Transfer) (TransferID, error) {
	return l.transferPrepared(func(*State) (Transfer, error) {
		return t, nil
	})
}

// Transfer applies a transfer under an ID chosen by the caller, for transfers which are retried with the same ID.
// The transfer is replayed in the position its ID gives it, so it must not depend on any transfer with a later ID.
func (l *Ledger) Transfer(tid TransferID, t Transfer) error {
	l.mu.Lock()

	defer l.mu.Unlock()

	return l.applyLocked(tid, t, nil)
}

func (s *State) applyKVPair() func(k, v []byte) error {
	return func(k, v []byte) error {
		tid, err := DeserialiseTransferID(k)
		if err != nil {
			return fmt.Errorf("decode transfer ID: %w", err)
		}

		// decode v into Transfer
		t, err := DeserialiseTransfer(bytes.NewReader(v))
		if err != nil {
			return fmt.Errorf("decode transfer %v: %w", tid, err)
		}

		if err := t.Valid(); err != nil {
			return fmt.Errorf("invalid transfer with ID %v: %w", tid, err)
		}

		// apply transfer to state
		if err := s.tryApply(t); err != nil {
			return fmt.Errorf("apply transfer %v: %w", tid, err)
		}

		if t.Stipend() {
			s.updateStipend(tid, t)
		}

		s.recordTimestamp(tid)

		return nil
	}
}

func makeState() State {
	return State{
		ownerItems: make(map[Owner]*Items),
		itemOwnersOne: make(map[CanOwnOne]*OwnersOne),
		itemOwnersMany: make(map[CanOwnMany]*OwnersMany),
		userLastStipend: make(map[User]TransferID),
	}
}

func readState(db *bolt.DB) (State, error) {
	s := makeState()
	err := db.View(func(tx *bolt.Tx) error {
		bucket := tx.Bucket(bucketNameBytes)
		if bucket == nil {
			return nil // empty state
		}

		return bucket.ForEach(s.applyKVPair())
	})

	return s, err
}

// NewLedgerWithTimeout opens a ledger, waiting at most timeout for another process to release the bbolt file.
// A zero timeout waits indefinitely.
func NewLedgerWithTimeout(dbPath string, timeout time.Duration) (*Ledger, error) {
	db, err := bolt.Open(dbPath, 0o600, &bolt.Options{
		Timeout: timeout,
	})
	if err != nil {
		return nil, fmt.Errorf("open db: %w", err)
	}

	s, err := readState(db)
	if err != nil {
		db.Close()
		return nil, fmt.Errorf("read state: %w", err)
	}

	l := &Ledger{
		db: db,
		state: s,
	}

	if err := l.backfillOwnerIndex(); err != nil {
		db.Close()
		return nil, fmt.Errorf("backfill owner history index: %w", err)
	}

	return l, nil
}

// backfillOwnerIndex builds the owner history index for ledgers written
// before it existed. Index creation and filling share one transaction,
// so a crash either leaves no bucket (and the next open retries) or the
// complete index.
func (l *Ledger) backfillOwnerIndex() error {
	return l.db.Update(func(tx *bolt.Tx) error {
		if tx.Bucket(ownerHistoryBucketNameBytes) != nil {
			return nil
		}

		bucket := tx.Bucket(bucketNameBytes)
		if bucket == nil {
			return nil
		}

		if _, err := tx.CreateBucketIfNotExists(ownerHistoryBucketNameBytes); err != nil {
			return fmt.Errorf("create owner history bucket: %w", err)
		}

		return bucket.ForEach(func(k, v []byte) error {
			t, err := DeserialiseTransfer(bytes.NewReader(v))
			if err != nil {
				return fmt.Errorf("decode transfer: %w", err)
			}

			tid, err := DeserialiseTransferID(k)
			if err != nil {
				return fmt.Errorf("decode transfer ID: %w", err)
			}

			return indexTransfer(tx, tid, t)
		})
	})
}

func NewLedger(dbPath string) (*Ledger, error) {
	return NewLedgerWithTimeout(dbPath, 0)
}

// clone makes a deep enough copy to validate a batch of transfers without touching live state.
func (s *State) clone() State {
	out := makeState()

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

// transferBatchLocked validates every transfer against a copy of state, then persists and applies them together. The caller must hold l.mu.
func (l *Ledger) transferBatchLocked(tids []TransferID, transfers []Transfer, allowStipends bool) error {
	if len(tids) != len(transfers) {
		return fmt.Errorf("batch has %d transfer IDs for %d transfers", len(tids), len(transfers))
	}

	if len(transfers) == 0 {
		return nil
	}

	seen := make(map[TransferID]struct{}, len(tids))

	for _, tid := range tids {
		if _, ok := seen[tid]; ok {
			return fmt.Errorf("%w: %v", ErrDuplicateTransferID, tid)
		}

		seen[tid] = struct{}{}
	}

	// Cheap read-only preconditions first, so an unaffordable or invalid batch doesn't pay for a full clone of the ledger
	if !allowStipends {
		for i, t := range transfers {
			if err := l.state.CanApply(t); err != nil {
				return fmt.Errorf("validate transfer %d (%v): %w", i, tids[i], err)
			}
		}
	}

	// dry run on a copy, so a failure in the second transfer leaves no trace of the first
	tmp := l.state.clone()

	for i, t := range transfers {
		if t.Stipend() && !allowStipends {
			return fmt.Errorf("transfer %d: stipend transfers cannot be batched", i)
		}

		if err := tmp.duplicateMint(t); err != nil {
			return fmt.Errorf("validate transfer %d (%v): %w", i, tids[i], err)
		}

		if err := tmp.tryApply(t); err != nil {
			return fmt.Errorf("validate transfer %d (%v): %w", i, tids[i], err)
		}
	}

	// persist all transfers in one bbolt transaction
	err := l.db.Update(func(tx *bolt.Tx) error {
		bucket, err := tx.CreateBucketIfNotExists(bucketNameBytes)
		if err != nil {
			return fmt.Errorf("create bucket: %w", err)
		}

		// Check every key before writing any, so a duplicate aborts the batch with nothing persisted.
		for _, tid := range tids {
			if bucket.Get(tid.Serialise()) != nil {
				return fmt.Errorf("%w: %v", ErrDuplicateTransferID, tid)
			}
		}

		for i, t := range transfers {
			buf := &bytes.Buffer{}

			if err := t.Serialise(buf); err != nil {
				return fmt.Errorf("serialise transfer %d: %w", i, err)
			}

			if err := bucket.Put(tids[i].Serialise(), buf.Bytes()); err != nil {
				return fmt.Errorf("put transfer %d: %w", i, err)
			}

			if err := indexTransfer(tx, tids[i], t); err != nil {
				return err
			}
		}

		return nil
	})
	if err != nil {
		return fmt.Errorf("append transfers to db: %w", err)
	}

	// validation already passed on the copy, so applying to live state can't fail
	for i, t := range transfers {
		if t.Stipend() {
			l.state.updateStipend(tids[i], t)
		}

		l.state.recordTimestamp(tids[i])
		l.state.ForceApply(t)
	}

	return nil
}

// Import applies a trusted batch of prepared transfers, including stipend-shaped mints, for state migration.
// Like transferBatch, either the whole batch lands or none of it does.
func (l *Ledger) Import(tids []TransferID, transfers []Transfer) error {
	l.mu.Lock()

	defer l.mu.Unlock()

	return l.transferBatchLocked(tids, transfers, true)
}

// transferBatch applies transfers together under new IDs, in order.
// Either the whole batch lands or none of it does, which is what multi-transfer operations like source creation need.
func (l *Ledger) transferBatch(transfers ...Transfer) ([]TransferID, error) {
	l.mu.Lock()

	defer l.mu.Unlock()

	tids := make([]TransferID, len(transfers))

	for i := range tids {
		tids[i] = l.nextTransferID()
		// The clock can step back between two IDs, so they count up from the first
		tids[i].timestamp = tids[0].timestamp + uint64(i)
	}

	return tids, l.transferBatchLocked(tids, transfers, false)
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
