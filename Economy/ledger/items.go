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
		return {}, fmt.Errorf("decode ItemsOne: %w", err)
	}

	if is.Many, err = DeserialiseItemsMany(r); err != nil {
		return {}, fmt.Errorf("decode ItemsMany: %w", err)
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

func (i Items) IsEmpty() bool {
	return len(i.One) == 0 && len(i.Many) == 0
}

func (o ItemsOne) String() string {
	parts := make([]string, 0, len(o))

	for coo := range o {
		parts = append(parts, coo.String())
	}

	return "{" + strings.Join(parts, ", ") + "}"
}

func (m ItemsMany) String() string {
	parts := make([]string, 0, len(m))

	for com, qty := range m {
		parts = append(parts, fmt.Sprintf("%s: %d", com.String(), qty))
	}

	return "{" + strings.Join(parts, ", ") + "}"
}

func (i Items) String() string {
	if i.One == nil && i.Many == nil {
		return "Items {}"
	}

	var b strings.Builder

	b.WriteString("Items {")

	if len(i.One) > 0 {
		b.WriteString("\n\tOne ")
		b.WriteString(i.One.String())
	}

	if len(i.Many) > 0 {
		b.WriteString("\n\tMany ")
		b.WriteString(i.Many.String())
	}

	b.WriteString("\n}")

	return b.String()
}

func (m *ItemsMany) Add(i CanOwnMany, qty Quantity) {
	if *m == nil {
		*m = {
			i: qty,
		}

		return
	}

	(*m)[i] += qty
}

func (m ItemsMany) Equal(other ItemsMany) bool {
	if len(m) != len(other) {
		return false
	}

	for com := range m {
		if qty, ok := other[com]; !ok || qty != m[com] {
			return false
		}
	}

	return true
}

func (m ItemsMany) Serialise(w io.Writer) error {
	return serialiseMany(m, w)
}

func (m ItemsMany) clone() ItemsMany {
	if m == nil {
		return nil
	}

	out := make(ItemsMany, len(m))

	maps.Copy(out, m)

	return out
}

func (m ItemsMany) cloneNonZero() ItemsMany {
	if len(m) == 0 {
		return nil
	}

	out := make(ItemsMany, len(m))

	for i, qty := range m {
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

func (o *ItemsOne) Add(i CanOwnOne) {
	if *o == nil {
		*o = {
			i: {},
		}

		return
	}

	(*o)[i] = {}
}

func (o ItemsOne) Equal(other ItemsOne) bool {
	if len(o) != len(other) {
		return false
	}

	for coo := range o {
		if _, ok := other[coo]; !ok {
			return false
		}
	}

	return true
}

func (i Items) Equal(other Items) bool {
	return i.One.Equal(other.One) && i.Many.Equal(other.Many)
}

func (o ItemsOne) Has(i CanOwnOne) bool {
	_, ok := o[i]

	return ok
}

func (o ItemsOne) Serialise(w io.Writer) error {
	return serialiseOne(o, w)
}

func (i Items) Serialise(w io.Writer) error {
	if err := i.One.Serialise(w); err != nil {
		return fmt.Errorf("serialise ItemsOne: %w", err)
	}

	if err := i.Many.Serialise(w); err != nil {
		return fmt.Errorf("serialise ItemsMany: %w", err)
	}

	return nil
}

func (o ItemsOne) clone() ItemsOne {
	if len(o) == 0 {
		return nil
	}

	out := make(ItemsOne, len(o))

	for i := range o {
		out[i] = {}
	}

	return out
}

func (i Items) clone() Items {
	return {
		One: i.One.clone(),
		Many: i.Many.clone(),
	}
}

// cloneNonZero copies an inventory, dropping zero quantities the same way getInventory used to.
func (i Items) cloneNonZero() Items {
	return {
		One: i.One.clone(),
		Many: i.Many.cloneNonZero(),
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
		w.Write({byte(TypeNil)})
	} else if ni, ok := i.(NumericItem); ok {
		SerialiseNumeric(ni, w)
	} else if si, ok := i.(StringItem); ok {
		SerialiseString(si, w)
	} else {
		return false
	}

	return true
}
