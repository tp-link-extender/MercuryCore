package ledger_test

import (
	. "Economy/ledger"
	"bytes"
	"encoding/binary"
	"io"
	"strings"
	"testing"
	"time"
)

func TestCollectionLengthLimits(t *testing.T) {
	cases := []struct {
		name string
		read func(io.Reader) error
	}{
		{
			name: "ItemsOne",
			read: func(r io.Reader) error {
				_, err := DeserialiseItemsOne(r)

				return err
			},
		},
		{
			name: "ItemsMany",
			read: func(r io.Reader) error {
				_, err := DeserialiseItemsMany(r)

				return err
			},
		},
		{
			name: "OwnersOne",
			read: func(r io.Reader) error {
				_, err := DeserialiseOwnersOne(r)

				return err
			},
		},
		{
			name: "OwnersMany",
			read: func(r io.Reader) error {
				_, err := DeserialiseOwnersMany(r)

				return err
			},
		},
	}

	var lenBuf [4]byte

	binary.BigEndian.PutUint32(lenBuf[:], uint32(MaxCollectionEntries)+1)

	for _, c := range cases {
		t.Run(c.name, func(t *testing.T) {
			err := c.read(bytes.NewReader(lenBuf[:]))
			if err == nil {
				t.Fatalf("expected an oversized %s length to be rejected", c.name)
			}

			if !strings.Contains(err.Error(), "exceeds limit") {
				t.Fatalf("expected a limit error, got %v", err)
			}
		})
	}
}

// A collection over the limit can be written yet never read back, so a transfer holding one would leave the ledger unable to open.
func TestOversizedTransferRejected(t *testing.T) {
	comps := make([]PackageComponent, 0, MaxCollectionEntries)
	creator := User{"creator"}
	sources := make(ItemsOne, MaxCollectionEntries)

	for i := range uint32(MaxCollectionEntries) {
		src := UnlimitedSource{i + 1}
		sources[src] = struct{}{}
		comps = append(comps, src)
	}

	name := t.TempDir() + "/ledger.db"
	l, err := NewLedger(name)

	if err != nil {
		t.Fatalf("create ledger: %v", err)
	}

	e := NewEconomy(l, 10, 10, 100, 10, 10, 10, time.Hour)

	if err := l.Transfer(MakeTransferID(), Transfer{
		{
			Owner: creator,
		},
		{
			Items: Items{
				One: sources,
			},
		},
	}); err != nil {
		t.Fatalf("Transfer: %v", err)
	}

	pkgSrc, _, err := e.CreatePackageSourceFree(creator, comps)
	if err != nil {
		t.Fatalf("CreatePackageSourceFree: %v", err)
	}

	// the package itself comes on top of its contents, which takes the sale over the limit
	if _, _, err := e.BuyPackage(User{"buyer"}, pkgSrc, 0); err == nil || !strings.Contains(err.Error(), "exceeds limit") {
		t.Error("expected a sale of more items than can be read back to be refused")
	}

	if err := l.Close(); err != nil {
		t.Fatalf("Close: %v", err)
	}

	l, err = NewLedger(name)

	if err != nil {
		t.Fatalf("reopen: %v", err)
	}

	l.Close()
}
