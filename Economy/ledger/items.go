package ledger

import (
	"encoding/binary"
	"fmt"
	"io"
	"maps"
	"strings"
)

type (
	ItemsOne map[CanOwnOne]struct{}
	Quantity uint64
	ItemsMany map[CanOwnMany]Quantity

	Items struct {
		One ItemsOne
		Many ItemsMany
	}
)

const (
	// MaxCollectionEntries caps how many entries a single deserialised collection may claim.
	// It is checked before allocating, so a forged length prefix cannot force a huge allocation.
	MaxCollectionEntries = 100_000

	// MaxStringIDBytes caps string item IDs. The wire format length-prefixes them with a single byte, so this is structural, not a policy choice.
	MaxStringIDBytes = 255
)

func DeserialiseItemsMany(r io.Reader) (ItemsMany, error) {
	return deserialiseMany[CanOwnMany](r, "ItemsMany", "item")
}

func DeserialiseItemsOne(r io.Reader) (ItemsOne, error) {
	return deserialiseOne[CanOwnOne](r, "ItemsOne", "item")
}

func DeserialiseItems(r io.Reader) (is Items, err error) {
	if is.One, err = DeserialiseItemsOne(r); err != nil {
		return Items{}, fmt.Errorf("decode ItemsOne: %w", err)
	}

	if is.Many, err = DeserialiseItemsMany(r); err != nil {
		return Items{}, fmt.Errorf("decode ItemsMany: %w", err)
	}

	return
}

func DeserialiseUint32(r io.Reader) (uint32, error) {
	n, err := readUint32(r)
	if err != nil {
		return 0, fmt.Errorf("read number: %w", err)
	}

	return n, nil
}

func DeserialiseUint64(r io.Reader) (uint64, error) {
	n, err := readUint64(r)
	if err != nil {
		return 0, fmt.Errorf("read number: %w", err)
	}

	return n, nil
}

func (is Items) IsEmpty() bool {
	return len(is.One) == 0 && len(is.Many) == 0
}

func (io ItemsOne) String() string {
	parts := make([]string, 0, len(io))

	for coo := range io {
		parts = append(parts, coo.String())
	}

	return "{" + strings.Join(parts, ", ") + "}"
}

func (im ItemsMany) String() string {
	parts := make([]string, 0, len(im))

	for com, qty := range im {
		parts = append(parts, fmt.Sprintf("%s: %d", com.String(), qty))
	}

	return "{" + strings.Join(parts, ", ") + "}"
}

func (is Items) String() string {
	if is.One == nil && is.Many == nil {
		return "Items {}"
	}

	var b strings.Builder

	b.WriteString("Items {")

	if len(is.One) > 0 {
		b.WriteString("\n\tOne ")
		b.WriteString(is.One.String())
	}

	if len(is.Many) > 0 {
		b.WriteString("\n\tMany ")
		b.WriteString(is.Many.String())
	}

	b.WriteString("\n}")

	return b.String()
}

func (im *ItemsMany) Add(i CanOwnMany, qty Quantity) {
	if *im == nil {
		*im = ItemsMany{
			i: qty,
		}

		return
	}

	(*im)[i] += qty
}

func (im ItemsMany) Equal(other ItemsMany) bool {
	if len(im) != len(other) {
		return false
	}

	for com := range im {
		if qty, ok := other[com]; !ok || qty != im[com] {
			return false
		}
	}

	return true
}

func (im ItemsMany) Serialise(w io.Writer) error {
	return serialiseMany(im, w)
}

func (im ItemsMany) clone() ItemsMany {
	if im == nil {
		return nil
	}

	out := make(ItemsMany, len(im))

	maps.Copy(out, im)

	return out
}

func (im ItemsMany) cloneNonZero() ItemsMany {
	if len(im) == 0 {
		return nil
	}

	out := make(ItemsMany, len(im))

	for i, qty := range im {
		if qty == 0 {
			continue
		}

		out[i] = qty
	}

	if len(out) == 0 {
		return nil
	}

	return out
}

func (io *ItemsOne) Add(i CanOwnOne) {
	if *io == nil {
		*io = ItemsOne{
			i: struct{}{},
		}

		return
	}

	(*io)[i] = struct{}{}
}

func (io ItemsOne) Equal(other ItemsOne) bool {
	if len(io) != len(other) {
		return false
	}

	for coo := range io {
		if _, ok := other[coo]; !ok {
			return false
		}
	}

	return true
}

func (is Items) Equal(other Items) bool {
	return is.One.Equal(other.One) && is.Many.Equal(other.Many)
}

func (io ItemsOne) Has(i CanOwnOne) bool {
	_, ok := io[i]

	return ok
}

func (io ItemsOne) Serialise(w io.Writer) error {
	return serialiseOne(io, w)
}

func (is Items) Serialise(w io.Writer) error {
	if err := is.One.Serialise(w); err != nil {
		return fmt.Errorf("serialise ItemsOne: %w", err)
	}

	if err := is.Many.Serialise(w); err != nil {
		return fmt.Errorf("serialise ItemsMany: %w", err)
	}

	return nil
}

func (io ItemsOne) clone() ItemsOne {
	if len(io) == 0 {
		return nil
	}

	out := make(ItemsOne, len(io))

	for i := range io {
		out[i] = struct{}{}
	}

	return out
}

func (is Items) clone() Items {
	return Items{
		One: is.One.clone(),
		Many: is.Many.clone(),
	}
}

// cloneNonZero copies an inventory, dropping zero quantities the same way getInventory used to.
func (is Items) cloneNonZero() Items {
	return Items{
		One: is.One.clone(),
		Many: is.Many.cloneNonZero(),
	}
}

func SerialiseNumeric(i NumericItem, w io.Writer) {
	idbuf := make([]byte, 5)
	idbuf[0] = byte(i.Type())

	binary.BigEndian.PutUint32(idbuf[1:], i.ID())
	w.Write(idbuf)
}

func SerialiseString(i StringItem, w io.Writer) {
	idstr := i.ID()
	idl := len(idstr)
	id := make([]byte, 2+idl)
	id[0] = byte(i.Type())
	id[1] = byte(idl)

	copy(id[2:], idstr)
	w.Write(id)
}

func SerialiseItem(i Item, w io.Writer) bool {
	if i == nil {
		w.Write([]byte{byte(TypeNil)})
	} else if ni, ok := i.(NumericItem); ok {
		SerialiseNumeric(ni, w)
	} else if si, ok := i.(StringItem); ok {
		SerialiseString(si, w)
	} else {
		return false
	}

	return true
}
