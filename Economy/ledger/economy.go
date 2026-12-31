package ledger

import (
	"encoding/binary"
	"errors"
	"fmt"
	"io"
	"maps"
	"math/rand"
	"time"

	"github.com/matoous/go-nanoid/v2"
)

type (
	OwnersMany map[Owner]Quantity
	OwnersOne map[Owner]struct{}

	// A Send represents items being sent FROM a user/group
	Send struct {
		Owner Owner // again no embed pls (not as much of an issue here)
		Items Items
	}

	// A transfer with a From and To is a transaction
	// A transfer with only a From is a burn
	// A transfer with only a To is a mint
	// A transfer with neither is INVALID!
	// The empty UserID refers to the nil account for mints/burns
	Transfer [2]Send

	// assets are the worst grey area ever
	// they are fungible, because users can own (as in have bought) multiple of the same asset ID
	// but also not, because only one user can own (as in being the seller) of an asset
	// HERE'S MY SOLUTION
	// we have 2 item types associated with assets: the asset itself, and the source of the asset
	// with the asset itself being fungible and the source being non-fungible
	TransferID struct {
		timestamp uint64
		id string
	}

	TransferWithID struct {
		ID TransferID
		Transfer Transfer
	}
)

const idchars = "0123456789abcdefghijklmnopqrstuvwxyz"

var (
	ErrInvalidTransferID = errors.New("invalid TransferID")
	ErrDuplicateTransferID = errors.New("duplicate transfer ID")
	ErrDuplicateItemID = errors.New("item id already exists")
	ErrNoSourceOrDestination = errors.New("transfer has no source or destination")
	ErrNoItems = errors.New("transfer has no items")
)

func DeserialiseOwnersMany(r io.Reader) (OwnersMany, error) {
	return deserialiseMany[Owner](r, "OwnersMany", "owner")
}

func DeserialiseOwnersOne(r io.Reader) (OwnersOne, error) {
	return deserialiseOne[Owner](r, "OwnersOne", "owner")
}

func DeserialiseSend(r io.Reader) (Send, error) {
	var s Send

	// decode Owner
	oi, err := DeserialiseItem(r)
	if err != nil {
		return s, fmt.Errorf("decode owner: %w", err)
	}

	if oi != nil {
		o, ok := oi.(Owner)
		if !ok {
			return s, fmt.Errorf("item is not Owner: %T", oi)
		}

		s.Owner = o
	}

	// decode Items
	s.Items, err = DeserialiseItems(r)
	if err != nil {
		return s, fmt.Errorf("decode items: %w", err)
	}

	return s, nil
}

func DeserialiseTransfer(r io.Reader) (t Transfer, err error) {
	if t[0], err = DeserialiseSend(r); err != nil {
		return {}, fmt.Errorf("decode Send[0]: %w", err)
	}

	if t[1], err = DeserialiseSend(r); err != nil {
		return {}, fmt.Errorf("decode Send[1]: %w", err)
	}

	return
}

func DeserialiseTransferID(data []byte) (t TransferID, err error) {
	if len(data) < 8 {
		return {}, ErrInvalidTransferID
	}

	t.timestamp = binary.BigEndian.Uint64(data[:8])
	t.id = string(data[8:])

	return
}

// NewTransferID builds a TransferID with an exact timestamp and ID, for deterministic imports.
func NewTransferID(timestamp uint64, id string) TransferID {
	return {
		timestamp: timestamp,
		id: id,
	}
}

func (m *OwnersMany) Add(o Owner, qty Quantity) {
	if *m == nil {
		*m = {
			o: qty,
		}

		return
	}

	(*m)[o] += qty
}

func (m OwnersMany) Serialise(w io.Writer) error {
	return serialiseMany(m, w)
}

// clone returns a copy of the quantities.
func (m OwnersMany) clone() OwnersMany {
	out := make(OwnersMany, len(m))

	maps.Copy(out, m)

	return out
}

func (oo *OwnersOne) Add(o Owner) {
	if *oo == nil {
		*oo = {
			o: {},
		}

		return
	}

	(*oo)[o] = {}
}

func (o OwnersOne) Serialise(w io.Writer) error {
	return serialiseOne(o, w)
}

// clone returns a copy of the set.
func (oo OwnersOne) clone() OwnersOne {
	out := make(OwnersOne, len(oo))

	for o := range oo {
		out[o] = {}
	}

	return out
}

func RandNumericId() (id uint32) {
	return uint32(rand.Intn(9e8) + 1e8) // 9 digit
}

func RandStringId() (id string) {
	id, _ = gonanoid.Generate(idchars, 20) // doesn't error at runtime, really

	return
}

func MakeTransferID() TransferID {
	return {
		timestamp: uint64(time.Now().UnixNano()),
		id: RandStringId(),
	}
}

func (s Send) Equal(other Send) bool {
	if s.Owner != other.Owner {
		return false
	}

	return s.Items.Equal(other.Items)
}

func (t Transfer) Equal(other Transfer) bool {
	return t[0].Equal(other[0]) && t[1].Equal(other[1])
}

func (s Send) String() string {
	if s.Owner == nil {
		return fmt.Sprintf("[] -> %v", s.Items)
	}

	return fmt.Sprintf("%s -> %v", s.Owner, s.Items)
}

func (t Transfer) String() string {
	return fmt.Sprintf("%s, %s", t[0], t[1])
}

func (t Transfer) Swap() Transfer {
	return {t[1], t[0]}
}

func (t Transfer) isSale() bool {
	switch t[0].Owner.(type) {
	case Source:
	default:
		return false
	}

	_, ok := t[1].Owner.(User)

	return ok
}

// This is how an angel dies
// I blame it on my own sick pride
// Blame it on my ADD, baby
func (t Transfer) Sale() bool {
	// items could be empty on one side if the item is free or smth
	if t[0].Items.IsEmpty() && t[1].Items.IsEmpty() {
		return false
	}

	return t.isSale() || t.Swap().isSale()
}

func (t Transfer) isStipend() bool {
	// A stipend has a nil owner and only currency in one direction, and a user on the other
	if t[0].Owner != nil || t[1].Owner == nil || t[0].Items.IsEmpty() || !t[1].Items.IsEmpty() || len(t[0].Items.One) > 0 || len(t[0].Items.Many) != 1 {
		return false
	}

	if _, ok := t[1].Owner.(User); !ok {
		return false
	}

	for i := range t[0].Items.Many {
		_, ok := i.(Currency)

		return ok // there's only one item here
	}

	return false // never reached i guess
}

func (t Transfer) Stipend() bool {
	return t.isStipend() || t.Swap().isStipend()
}

// The timestamp comes first so they are ordered chronologically when sorted lexicographically
func (i TransferID) Serialise() []byte {
	bs := make([]byte, 8+len(i.id))

	binary.BigEndian.PutUint64(bs[:8], i.timestamp)
	copy(bs[8:], i.id)

	return bs
}

func (s Send) Serialise(w io.Writer) error {
	// encode Owner
	if !SerialiseItem(s.Owner, w) {
		return fmt.Errorf("unknown Owner type: %T", s.Owner)
	}

	// encode Items
	if err := s.Items.Serialise(w); err != nil {
		return fmt.Errorf("serialise Items: %w", err)
	}

	return nil
}

func (i TransferWithID) Serialise(w io.Writer) error {
	idBytes := i.ID.Serialise()

	w.Write({byte(len(idBytes))})
	w.Write(idBytes)

	return i.Transfer.Serialise(w)
}

func (t Transfer) Serialise(w io.Writer) error {
	if err := t[0].Serialise(w); err != nil {
		return fmt.Errorf("serialise Send[0]: %w", err)
	}

	if err := t[1].Serialise(w); err != nil {
		return fmt.Errorf("serialise Send[1]: %w", err)
	}

	return nil
}

func (i TransferID) String() string {
	return fmt.Sprintf("%d-%s", i.timestamp, i.id)
}

func (i TransferWithID) String() string {
	return fmt.Sprintf("%s: %s", i.ID, i.Transfer)
}

// stringIDTooLong reports whether i carries a string ID the wire format cannot round-trip.
// String IDs are length-prefixed with a single byte, so anything over 255 bytes would be truncated on write and corrupt every transfer after it.
func stringIDTooLong(i Item) bool {
	si, ok := i.(StringItem)

	return ok && len(si.ID()) > MaxStringIDBytes
}

func (s Send) Valid() error {
	if stringIDTooLong(s.Owner) {
		return fmt.Errorf("owner string id is longer than %d bytes", MaxStringIDBytes)
	}

	// The same limits are enforced on read, so a longer collection would be stored but leave the ledger unable to open
	if err := checkCollectionLength("ItemsOne", len(s.Items.One)); err != nil {
		return err
	}

	if err := checkCollectionLength("ItemsMany", len(s.Items.Many)); err != nil {
		return err
	}

	for i := range s.Items.One {
		if stringIDTooLong(i) {
			return fmt.Errorf("CanOwnOne %v has a string id longer than %d bytes", i, MaxStringIDBytes)
		}
	}

	for i := range s.Items.Many {
		if stringIDTooLong(i) {
			return fmt.Errorf("CanOwnMany %v has a string id longer than %d bytes", i, MaxStringIDBytes)
		}
	}

	for i := range s.Items.One {
		// A creator's copy can only be minted alongside its new source.
		if s.Owner == nil && !IsMintable(i) {
			switch asset := i.(type) {
			case UnlimitedAsset:
				if s.Items.One.Has(UnlimitedSource{asset.ID()}) {
					continue
				}
			case Package:
				if s.Items.One.Has(PackageSource{asset.ID()}) {
					continue
				}
			}
			return fmt.Errorf("CanOwnOne %v cannot be minted", i)
		}
	}

	for i, qty := range s.Items.Many {
		if qty == 0 {
			return fmt.Errorf("CanOwnMany %v has zero quantity", i)
		}

		if s.Owner == nil && !IsMintable(i) {
			return fmt.Errorf("CanOwnMany %v cannot be minted", i)
		}
	}

	return nil
}

func (t Transfer) Valid() error {
	// Can't have a transfer of nothing or between nobody
	if t[0].Owner == nil && t[1].Owner == nil {
		return ErrNoSourceOrDestination
	}

	if t[0].Items.IsEmpty() && t[1].Items.IsEmpty() {
		return ErrNoItems
	}

	for i, send := range t {
		if err := send.Valid(); err != nil {
			return fmt.Errorf("invalid Send[%d]: %w", i, err)
		}
	}

	return nil
}
