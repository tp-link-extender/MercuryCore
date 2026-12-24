package ledger

import (
	"encoding/binary"
	"fmt"
	"io"
	"reflect"
)

// The wire format has 2 kinds of collection: a set of items, and a set of items which each have a quantity. Both start with a uint32 count.

// collectable is an item interface which can be a map key.
type collectable interface {
	comparable
	Item
}

func checkCollectionLength(name string, l int) error {
	if l > MaxCollectionEntries {
		return fmt.Errorf("%s length %d exceeds limit %d", name, l, MaxCollectionEntries)
	}

	return nil
}

// itemKind is the name of an item interface, for errors.
func itemKind[T Item]() string {
	return reflect.TypeFor[T]().Name()
}

// deserialiseEntry reads an item which has to be a T. role is what the collection holds, for errors.
func deserialiseEntry[T Item](r io.Reader, role string) (entry T, err error) {
	i, err := DeserialiseItem(r)
	if err != nil {
		return entry, fmt.Errorf("decode %s: %w", role, err)
	}

	entry, ok := i.(T)
	if !ok {
		return entry, fmt.Errorf("item is not %s: %T", itemKind[T](), i)
	}

	return entry, nil
}

func readUint32(r io.Reader) (uint32, error) {
	var buf [4]byte

	_, err := io.ReadFull(r, buf[:])

	return binary.BigEndian.Uint32(buf[:]), err
}

func deserialiseLength(r io.Reader, name string) (uint32, error) {
	l, err := readUint32(r)
	if err != nil {
		return 0, fmt.Errorf("read %s length: %w", name, err)
	}

	return l, checkCollectionLength(name, int(l))
}

func deserialiseOne[T collectable](r io.Reader, name, role string) (map[T]struct{}, error) {
	l, err := deserialiseLength(r, name)
	if err != nil {
		return nil, err
	}

	items := make(map[T]struct{}, l)

	for range l {
		i, err := deserialiseEntry[T](r, role)
		if err != nil {
			return nil, err
		}

		items[i] = struct{}{}
	}

	return items, nil
}

func readUint64(r io.Reader) (uint64, error) {
	var buf [8]byte

	_, err := io.ReadFull(r, buf[:])

	return binary.BigEndian.Uint64(buf[:]), err
}

func deserialiseMany[T collectable](r io.Reader, name, role string) (map[T]Quantity, error) {
	l, err := deserialiseLength(r, name)
	if err != nil {
		return nil, err
	}

	items := make(map[T]Quantity, l)

	for range l {
		i, err := deserialiseEntry[T](r, role)
		if err != nil {
			return nil, err
		}

		qty, err := readUint64(r)
		if err != nil {
			return nil, fmt.Errorf("read quantity: %w", err)
		}

		items[i] = Quantity(qty)
	}

	return items, nil
}

func serialiseUint32(n uint32, w io.Writer) {
	var buf [4]byte

	binary.BigEndian.PutUint32(buf[:], n)
	w.Write(buf[:])
}

func serialiseOne[T collectable](items map[T]struct{}, w io.Writer) error {
	// watch out don't have more than 4 billion inventory items lolll
	serialiseUint32(uint32(len(items)), w)

	for i := range items {
		if !SerialiseItem(i, w) {
			return fmt.Errorf("unknown %s type: %T", itemKind[T](), i)
		}
	}

	return nil
}

func serialiseUint64(n uint64, w io.Writer) {
	var buf [8]byte

	binary.BigEndian.PutUint64(buf[:], n)
	w.Write(buf[:])
}

func serialiseMany[T collectable](items map[T]Quantity, w io.Writer) error {
	serialiseUint32(uint32(len(items)), w)

	for i, qty := range items {
		if !SerialiseItem(i, w) {
			return fmt.Errorf("unknown %s type: %T", itemKind[T](), i)
		}

		serialiseUint64(uint64(qty), w)
	}

	return nil
}
