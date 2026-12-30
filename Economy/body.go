package main

import (
	"fmt"
	"io"
	"net/http"
	"reflect"

	. "Economy/ledger"
)

// body reads the fields of a request in order.
// The first failure is kept and every later read is skipped, so a route can read everything it needs and then check once, with refused.
type body struct {
	r io.Reader
	err error
}

func (b *body) fail(format string, args ...any) {
	if b.err == nil {
		b.err = fmt.Errorf(format, args...)
	}
}

// purchaseKey reads the rest of the body as a purchase key.
func (b *body) purchaseKey() string {
	if b.err != nil {
		return ""
	}

	key, err := io.ReadAll(b.r)
	if err != nil || !purchaseKeyPattern.Match(key) {
		b.fail("invalid purchase key")
	}

	return string(key)
}

// refused reports whether the body could not be read, answering the request if so.
func (b *body) refused(w http.ResponseWriter) bool {
	if b.err == nil {
		return false
	}

	fail(w, http.StatusBadRequest, "%v", b.err)

	return true
}

func (b *body) uint32(label string) uint32 {
	if b.err != nil {
		return 0
	}

	n, err := DeserialiseUint32(b.r)
	if err != nil {
		b.fail("decode %s: %v", label, err)
	}

	return n
}

// historyLimit reads how many transfers to return, refusing more than the service returns at once.
func (b *body) historyLimit() uint32 {
	n := b.uint32("number")
	if n > maxHistoryEntries {
		b.fail("history limit is %d", maxHistoryEntries)
	}

	return n
}

// packageComponents reads a component count and that many package components.
func (b *body) packageComponents() []PackageComponent {
	count := b.uint32("component count")
	if count > MaxCollectionEntries {
		b.fail("component count %d exceeds limit %d", count, MaxCollectionEntries)
	}

	if b.err != nil {
		return nil
	}

	comps := make([]PackageComponent, 0, count)

	for index := range count {
		i, err := DeserialiseItem(b.r)
		if err != nil {
			b.fail("decode component %d: %v", index, err)
			return nil
		}

		c, ok := i.(PackageComponent)
		if !ok {
			b.fail("component %d is not a package component: %T", index, i)
			return nil
		}

		comps = append(comps, c)
	}

	return comps
}

func (b *body) uint64(label string) uint64 {
	if b.err != nil {
		return 0
	}

	n, err := DeserialiseUint64(b.r)
	if err != nil {
		b.fail("decode %s: %v", label, err)
	}

	return n
}

// itemTypeName is %T for type parameters: %T on a zero value prints <nil> when T is instantiated with an interface (nil interface = no dynamic type).
func itemTypeName[T any]() string {
	return reflect.TypeFor[T]().String()
}

// readItem reads an item which has to be a T.
func readItem[T Item](b *body) (t T) {
	if b.err != nil {
		return
	}

	i, err := DeserialiseItem(b.r)
	if err != nil {
		b.fail("decode %s: %v", itemTypeName[T](), err)
		return
	}

	t, ok := i.(T)
	if !ok {
		b.fail("item is not %s: %T", itemTypeName[T](), i)
	}

	return
}
