package ledger_test

import (
	"encoding/binary"
	"slices"
	"testing"
	"time"

	. "Economy/ledger"
)

func TestWardrobe(t *testing.T) {
	_, _, e, buyer, limited := purchaseTest(t)
	staff := User{"staff"}
	component, _, err := e.CreateUnlimitedSourceFree(staff)
	if err != nil {
		t.Fatal(err)
	}
	pkg, _, err := e.CreatePackageSourceFree(staff, []PackageComponent{component})
	if err != nil {
		t.Fatal(err)
	}
	tid, err := e.Purchase(buyer, pkg, 0, 1, purchaseKey)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := e.Purchase(buyer, limited, 30, 1, otherPurchaseKey); err != nil {
		t.Fatal(err)
	}
	items, err := e.Wardrobe(buyer)
	if err != nil {
		t.Fatal(err)
	}
	want := binary.BigEndian.Uint64(tid.Serialise()) / uint64(time.Millisecond)
	if items.Bought[pkg.Id] != want || items.Bought[limited.Id] == 0 || len(items.Bought) != 2 {
		t.Fatalf("unexpected receipts: %+v", items)
	}
	if !slices.Contains(items.Assets, component.Id) || !slices.Contains(items.Assets, pkg.Id) ||
		!slices.Contains(items.Limited, limited.Id) || !slices.Equal(items.Packages[pkg.Id], []uint32{component.Id}) {
		t.Fatalf("unexpected inventory: %+v", items)
	}
	other := User{"buyer2"}
	if _, _, err := e.BuyLimitedAsset(other, limited, 0, 1); err != nil {
		t.Fatal(err)
	}
	withoutReceipt, err := e.Wardrobe(other)
	if err != nil || len(withoutReceipt.Bought) != 0 || len(withoutReceipt.Limited) != 1 {
		t.Fatalf("other buyers' receipts must be excluded: %+v %v", withoutReceipt, err)
	}
}
