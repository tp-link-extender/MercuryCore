package main

import (
	. "Economy/ledger"
	"encoding/binary"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"regexp"
	"strconv"
)

var (
	// routes are kept in step with the Route union in client/api.ts
	routes = []struct {
		path string
		h func(*EconomyServer, http.ResponseWriter, *body)
	}{
		{"ownsOne", (*EconomyServer).ownsOneRoute},
		{"ownsMany", (*EconomyServer).ownsManyRoute},
		{"ownersOne", (*EconomyServer).ownersOneRoute},
		{"ownersMany", (*EconomyServer).ownersManyRoute},
		{"countOwnersOne", (*EconomyServer).countOwnersOneRoute},
		{"countOwnersMany", (*EconomyServer).countOwnersManyRoute},
		{"inventory", (*EconomyServer).inventoryRoute},
		{"inventoryCopies", (*EconomyServer).inventoryCopiesRoute},
		{"placeInventory", (*EconomyServer).placeInventoryRoute},
		{"placeOwners", (*EconomyServer).placeOwnersRoute},
		{"balance", (*EconomyServer).balanceRoute},
		{"prices", (*EconomyServer).pricesRoute},
		{"stipend", (*EconomyServer).stipendRoute},
		{"createStaffLimited", (*EconomyServer).createStaffLimitedRoute},
		{"editLimited", (*EconomyServer).editLimitedRoute},
		{"resellers", (*EconomyServer).resellersRoute},
		{"trades", (*EconomyServer).tradesRoute},
		{"closeTrades", (*EconomyServer).closeTradesRoute},
		{"tradeInventory", (*EconomyServer).tradeInventoryRoute},
		{"tradeValues", (*EconomyServer).tradeValuesRoute},
		{"changeTrade", (*EconomyServer).changeTradeRoute},
		{"listCopy", (*EconomyServer).listCopyRoute},
		{"cancelResale", (*EconomyServer).cancelResaleRoute},
		{"buyResale", (*EconomyServer).buyResaleRoute},
		{"limitedListings", (*EconomyServer).limitedListingsRoute},
		{"createLimitedSource", (*EconomyServer).createLimitedSourceRoute},
		{"createUnlimitedSource", (*EconomyServer).createUnlimitedSourceRoute},
		// The caller must have authorised a staff member (permission level 3+): the Economy has no permission model and only the shared key protects this route.
		{"createUnlimitedSourceFree", (*EconomyServer).createUnlimitedSourceFreeRoute},
		{"createModelSource", (*EconomyServer).createModelSourceRoute},
		{"createPlace", (*EconomyServer).createPlaceRoute},
		{"createPlaceAt", (*EconomyServer).createPlaceAtRoute},
		// The Site verifies administrator permissions.
		{"createPlaceAtUnlimited", (*EconomyServer).createPlaceAtUnlimitedRoute},
		{"createGroup", (*EconomyServer).createGroupRoute},
		{"createGroupAt", (*EconomyServer).createGroupAtRoute},
		{"createUnlimitedSourceAt", (*EconomyServer).createUnlimitedSourceAtRoute},
		// The Site buys through purchase, which is safe to retry. The buy routes are kept for older clients.
		{"purchase", (*EconomyServer).purchaseRoute},
		{"buyUnlimitedAsset", (*EconomyServer).buyUnlimitedAssetRoute},
		{"buyLimitedAsset", (*EconomyServer).buyLimitedAssetRoute},
		{"createPackageSource", (*EconomyServer).createPackageSourceRoute},
		// The caller must have authorised a staff member (permission level 3+): the Economy has no permission model and only the shared key protects this route.
		{"createPackageSourceFree", (*EconomyServer).createPackageSourceFreeRoute},
		{"buyPackage", (*EconomyServer).buyPackageRoute},
		{"packageContents", (*EconomyServer).packageContentsRoute},
		{"limitedSources", (*EconomyServer).limitedSourcesRoute},
		{"packageItems", (*EconomyServer).packageItemsRoute},
		{"history", (*EconomyServer).historyRoute},
		{"historyOwner", (*EconomyServer).historyOwnerRoute},
	}

	// purchaseKeyPattern is a lowercase UUID. Only one spelling is accepted, so the same key can't be sent in a form that looks new.
	purchaseKeyPattern = regexp.MustCompile(`^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$`)
	groupIDPattern = regexp.MustCompile(`^[0-9a-z]{20}$`)
)

func (e *EconomyServer) balanceRoute(w http.ResponseWriter, b *body) {
	o := readItem[Owner](b)

	if b.refused(w) {
		return
	}

	if u, ok := o.(User); ok {
		balance, nextStipend := e.BalanceWithStipend(u)

		w.Header().Set("X-Next-Stipend-At", strconv.FormatInt(max(0, nextStipend.UnixMilli()), 10))
		fmt.Fprintf(w, "%d", balance)

		return
	}

	fmt.Fprintf(w, "%d", e.Balance(o))
}

func (e *EconomyServer) countOwnersManyRoute(w http.ResponseWriter, b *body) {
	com := readItem[CanOwnMany](b)

	if b.refused(w) {
		return
	}

	fmt.Fprintf(w, "%d", e.CountOwnersMany(com))
}

func (e *EconomyServer) countOwnersOneRoute(w http.ResponseWriter, b *body) {
	coo := readItem[CanOwnOne](b)

	if b.refused(w) {
		return
	}

	fmt.Fprintf(w, "%d", e.CountOwnersOne(coo))
}

func (e *EconomyServer) ownsManyRoute(w http.ResponseWriter, b *body) {
	o := readItem[Owner](b)
	com := readItem[CanOwnMany](b)

	if b.refused(w) {
		return
	}

	fmt.Fprintf(w, "%d", e.OwnsMany(o, com))
}

// pricesRoute returns the service's configured prices so clients can display exactly what will be charged. Prices are uint64 quantities, so this is returned as 6 consecutive big-endian uint64s in a fixed order.
func (e *EconomyServer) pricesRoute(w http.ResponseWriter, b *body) {
	prices := []Quantity{
		e.PlacePrice,
		e.GroupPrice,
		e.LimitedSourcePrice,
		e.UnlimitedSourcePrice,
		e.PackageSourcePrice,
		e.StipendAmount,
	}
	buf := make([]byte, 8*len(prices))

	for i, p := range prices {
		binary.BigEndian.PutUint64(buf[i*8:], uint64(p))
	}

	w.Write(buf)
}

// ahh b2i, my favourite (though this one's with uint8)
func b2i(b bool) uint8 {
	if b {
		return 1
	}

	return 0
}

func (e *EconomyServer) ownsOneRoute(w http.ResponseWriter, b *body) {
	o := readItem[Owner](b)
	coo := readItem[CanOwnOne](b)

	if b.refused(w) {
		return
	}

	w.Write({b2i(e.OwnsOne(o, coo))})
}

// fail writes a formatted error response.
func fail(w http.ResponseWriter, status int, format string, args ...any) {
	http.Error(w, fmt.Sprintf(format, args...), status)
}

// nineDigits reports whether an ID is in the range the Economy issues.
func nineDigits(id uint32) bool {
	return id >= 100_000_000 && id < 1_000_000_000
}

// refuse answers a request which the ledger turned down. Refusals that the Site handles separately have a status of their own.
func refuse(w http.ResponseWriter, action string, err error) {
	switch {
	case errors.Is(err, ErrPlaceLimit), errors.Is(err, ErrPurchaseKeyReused):
		fail(w, http.StatusConflict, "%v", err)
	case errors.Is(err, ErrStipendNotReady):
		fail(w, http.StatusTooManyRequests, "%v", err) // we're not using 425
	default:
		fail(w, http.StatusBadRequest, "%s error: %v", action, err)
	}
}

// acknowledge answers a request which has nothing to return, such as its transfer ID, as the Site has no use for one.
func acknowledge(w http.ResponseWriter, action string, err error) {
	if err != nil {
		refuse(w, action, err)
		return
	}

	w.WriteHeader(http.StatusNoContent)
}

// acknowledgeCreated answers a creation whose ID the Site chose. A retry after a lost response must acknowledge what this user already paid for.
func (e *EconomyServer) acknowledgeCreated(w http.ResponseWriter, u User, item CanOwnOne, err error) {
	if err != nil && e.OwnsOne(u, item) {
		err = nil
	}

	if _, place := item.(Place); place && (errors.Is(err, ErrInsufficientQuantity) || errors.Is(err, ErrTradeFunds)) {
		fail(w, http.StatusPaymentRequired, "insufficient available currency")
		return
	}

	acknowledge(w, "create "+item.String(), err)
}

func (e *EconomyServer) buyLimitedAssetRoute(w http.ResponseWriter, b *body) {
	u := readItem[User](b)
	src := readItem[LimitedSource](b)
	priceEach := b.uint64("priceEach")
	qty := b.uint64("quantity")

	if b.refused(w) {
		return
	}

	_, _, err := e.BuyLimitedAsset(u, src, Quantity(priceEach), Quantity(qty))

	acknowledge(w, "buy limited asset", err)
}

func (e *EconomyServer) buyPackageRoute(w http.ResponseWriter, b *body) {
	u := readItem[User](b)
	src := readItem[PackageSource](b)
	price := b.uint64("price")

	if b.refused(w) {
		return
	}

	_, _, err := e.BuyPackage(u, src, Quantity(price))

	acknowledge(w, "buy package", err)
}

func (e *EconomyServer) buyUnlimitedAssetRoute(w http.ResponseWriter, b *body) {
	u := readItem[User](b)
	src := readItem[UnlimitedSource](b)
	price := b.uint64("price")

	if b.refused(w) {
		return
	}

	_, _, err := e.BuyUnlimitedAsset(u, src, Quantity(price))

	acknowledge(w, "buy unlimited asset", err)
}

func (e *EconomyServer) createGroupAtRoute(w http.ResponseWriter, b *body) {
	u := readItem[User](b)
	g := readItem[Group](b)

	if b.refused(w) {
		return
	}

	if !groupIDPattern.MatchString(g.ID()) {
		fail(w, http.StatusBadRequest, "expected a group id of 20 lowercase letters and digits")
		return
	}

	_, err := e.CreateGroupAt(u, g)

	e.acknowledgeCreated(w, u, g, err)
}

func (e *EconomyServer) createPlaceAtImpl(w http.ResponseWriter, b *body, create func(User, Place) (TransferID, error)) {
	u := readItem[User](b)
	p := readItem[Place](b)

	if b.refused(w) {
		return
	}

	if !nineDigits(p.ID()) {
		fail(w, http.StatusBadRequest, "expected a 9-digit place id")
		return
	}

	_, err := create(u, p)

	e.acknowledgeCreated(w, u, p, err)
}

func (e *EconomyServer) createPlaceAtRoute(w http.ResponseWriter, b *body) {
	e.createPlaceAtImpl(w, b, e.CreatePlaceAt)
}

func (e *EconomyServer) createPlaceAtUnlimitedRoute(w http.ResponseWriter, b *body) {
	e.createPlaceAtImpl(w, b, e.CreatePlaceAtUnlimited)
}

func (e *EconomyServer) createUnlimitedSourceAtRoute(w http.ResponseWriter, b *body) {
	u := readItem[User](b)
	src := readItem[UnlimitedSource](b)

	if b.refused(w) {
		return
	}

	if !nineDigits(src.ID()) {
		fail(w, http.StatusBadRequest, "expected a 9-digit source id")
		return
	}

	_, err := e.CreateUnlimitedSourceAt(u, src)

	e.acknowledgeCreated(w, u, src, err)
}

// purchaseRoute buys from any source under a key chosen by the caller. Sending the same purchase again acknowledges the original.
func (e *EconomyServer) purchaseRoute(w http.ResponseWriter, b *body) {
	u := readItem[User](b)
	src := readItem[Source](b)
	priceEach := b.uint64("priceEach")
	qty := b.uint64("quantity")
	key := b.purchaseKey()

	if b.refused(w) {
		return
	}

	_, err := e.Purchase(u, src, Quantity(priceEach), Quantity(qty), key)

	acknowledge(w, "purchase", err)
}

// we'll expose MintCurrency some other time

func (e *EconomyServer) stipendRoute(w http.ResponseWriter, b *body) {
	u := readItem[User](b)

	if b.refused(w) {
		return
	}

	// wdc about the tid (what would we even do with it in where this API is called from??)
	_, err := e.Stipend(u)

	acknowledge(w, "stipend", err)
}

// answerCreated returns the item that a creation chose the ID of.
func answerCreated(w http.ResponseWriter, action string, item Item, err error) {
	if err != nil {
		refuse(w, action, err)
		return
	}

	SerialiseItem(item, w)
}

func (e *EconomyServer) createGroupRoute(w http.ResponseWriter, b *body) {
	u := readItem[User](b)

	if b.refused(w) {
		return
	}

	g, _, err := e.CreateGroup(u)

	answerCreated(w, "create group", g, err)
}

func (e *EconomyServer) resellersRoute(w http.ResponseWriter, b *body) {
	src := readItem[LimitedSource](b)
	user := readItem[User](b)
	if b.refused(w) { return }
	page, err := e.Resellers(src, user)
	if err != nil {
		refuse(w, "resellers", err)
		return
	}
	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(page)
}

func (e *EconomyServer) listCopyRoute(w http.ResponseWriter, b *body) {
	src := readItem[LimitedSource](b)
	user := readItem[User](b)
	serial := Quantity(b.uint64("copy number"))
	price := Quantity(b.uint64("price"))
	if b.refused(w) { return }
	acknowledge(w, "list limited copy", e.ListCopy(src,user,serial,price))
}

func resaleID(b *body) string {
	id,err := io.ReadAll(b.r)
	if err != nil || !groupIDPattern.Match(id) {
		b.fail("invalid listing ID")
	}
	return string(id)
}

func (e *EconomyServer) cancelResaleRoute(w http.ResponseWriter, b *body) {
	src := readItem[LimitedSource](b)
	user := readItem[User](b)
	serial := Quantity(b.uint64("copy number"))
	id := resaleID(b)
	if b.refused(w) { return }
	acknowledge(w, "cancel resale", e.CancelResale(src,user,serial,id))
}

func (e *EconomyServer) buyResaleRoute(w http.ResponseWriter, b *body) {
	src := readItem[LimitedSource](b)
	user := readItem[User](b)
	serial := Quantity(b.uint64("copy number"))
	price := Quantity(b.uint64("price"))
	id := resaleID(b)
	if b.refused(w) { return }
	acknowledge(w, "buy resale", e.BuyResale(src,user,serial,price,id))
}

func readSale(b *body) LimitedSale {
	return LimitedSale{
		Enabled: b.uint32("enabled") == 1,
		Deadline: int64(b.uint64("deadline")),
		Revision: b.uint64("revision"),
	}
}

func (e *EconomyServer) createStaffLimitedRoute(w http.ResponseWriter, b *body) {
	u := readItem[User](b)
	qty := b.uint64("stock")
	sale := readSale(b)
	if b.refused(w) {
		return
	}
	src, err := e.CreateStaffLimited(u, Quantity(qty), sale)
	answerCreated(w, "create staff limited", src, err)
}

func (e *EconomyServer) editLimitedRoute(w http.ResponseWriter, b *body) {
	src := readItem[LimitedSource](b)
	qty := b.uint64("additional copies")
	sale := readSale(b)
	if b.refused(w) {
		return
	}
	acknowledge(w,"edit limited",e.EditLimited(src, Quantity(qty), sale))
}

func (e *EconomyServer) limitedListingsRoute(w http.ResponseWriter, b *body) {
	rows, err := e.LimitedListings()
	if err != nil {
		fail(w, http.StatusInternalServerError, "read sales: %v",err)
		return
	}
	w.Header().Set("Content-Type","application/json")
	json.NewEncoder(w).Encode(rows)
}

func (e *EconomyServer) createLimitedSourceRoute(w http.ResponseWriter, b *body) {
	u := readItem[User](b)
	qty := b.uint64("stock quantity")

	if b.refused(w) {
		return
	}

	// again wdc about the tid because we'll probably be redirecting and the src is what we actually want
	src, _, err := e.CreateLimitedSource(u, Quantity(qty))

	answerCreated(w, "create limited source", src, err)
}

func (e *EconomyServer) createModelSourceRoute(w http.ResponseWriter, b *body) {
	u := readItem[User](b)
	started := b.uint64("model transfer time")

	if b.refused(w) {
		return
	}

	publication, err := io.ReadAll(io.LimitReader(b.r, 37))
	if err != nil || len(publication) != 36 || started == 0 {
		fail(w, http.StatusBadRequest, "invalid model transfer")
		return
	}

	src, err := e.CreateModelSource(u, started, string(publication))

	answerCreated(w, "create model source", src, err)
}

func (e *EconomyServer) createPackageSourceImpl(w http.ResponseWriter, b *body, create func(User, []PackageComponent) (PackageSource, TransferID, error)) {
	u := readItem[User](b)
	comps := b.packageComponents()

	if b.refused(w) {
		return
	}

	src, _, err := create(u, comps)

	answerCreated(w, "create package source", src, err)
}

// createPackageSourceFreeRoute hands out a package source without charging. The caller must have authorised a staff member (permission level 3+), since the Economy has no permission model.
func (e *EconomyServer) createPackageSourceFreeRoute(w http.ResponseWriter, b *body) {
	e.createPackageSourceImpl(w, b, e.CreatePackageSourceFree)
}

func (e *EconomyServer) createPackageSourceRoute(w http.ResponseWriter, b *body) {
	e.createPackageSourceImpl(w, b, e.CreatePackageSource)
}

func (e *EconomyServer) createPlaceRoute(w http.ResponseWriter, b *body) {
	u := readItem[User](b)

	if b.refused(w) {
		return
	}

	p, _, err := e.CreatePlace(u)

	answerCreated(w, "create place", p, err)
}

func (e *EconomyServer) createUnlimitedSourceImpl(w http.ResponseWriter, b *body, create func(User) (UnlimitedSource, TransferID, error)) {
	u := readItem[User](b)

	if b.refused(w) {
		return
	}

	src, _, err := create(u)

	answerCreated(w, "create unlimited source", src, err)
}

// Site checks permission to upload the asset type before requesting a free source.
func (e *EconomyServer) createUnlimitedSourceFreeRoute(w http.ResponseWriter, b *body) {
	e.createUnlimitedSourceImpl(w, b, e.CreateUnlimitedSourceFree)
}

func (e *EconomyServer) createUnlimitedSourceRoute(w http.ResponseWriter, b *body) {
	e.createUnlimitedSourceImpl(w, b, e.CreateUnlimitedSource)
}

func registerRoutes(mux *http.ServeMux, es *EconomyServer) {
	for _, r := range routes {
		mux.HandleFunc("POST /"+r.path, func(w http.ResponseWriter, req *http.Request) {
			r.h(es, w, &body{
				r: req.Body,
			})
		})
	}
}

// writeSerialised returns a collection. An ItemsOne has to be wrapped in Items, as on its own it leaves the ItemsMany length off the end, which makes the response unparseable.
func writeSerialised(w http.ResponseWriter, name string, v interface {
	Serialise(io.Writer) error
}) {
	if err := v.Serialise(w); err != nil {
		fail(w, http.StatusInternalServerError, "serialise %s: %v", name, err)
	}
}

func (e *EconomyServer) inventoryRoute(w http.ResponseWriter, b *body) {
	o := readItem[Owner](b)

	if b.refused(w) {
		return
	}

	writeSerialised(w, "inventory", e.Inventory(o))
}

func (e *EconomyServer) inventoryCopiesRoute(w http.ResponseWriter, b *body) {
	user := readItem[User](b)
	if b.refused(w) {
		return
	}
	var ids []uint32
	data, err := io.ReadAll(b.r)
	if err != nil || json.Unmarshal(data, &ids) != nil || ids == nil {
		fail(w, http.StatusBadRequest, "invalid inventory asset IDs")
		return
	}
	copies, err := e.InventoryCopies(user, ids)
	if err != nil {
		refuse(w, "read inventory copies", err)
		return
	}
	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(copies)
}

func (e *EconomyServer) limitedSourcesRoute(w http.ResponseWriter, b *body) {
	writeSerialised(w, "limited sources", Items{
		One: e.LimitedSources(),
	})
}

func (e *EconomyServer) ownersManyRoute(w http.ResponseWriter, b *body) {
	com := readItem[CanOwnMany](b)

	if b.refused(w) {
		return
	}

	writeSerialised(w, "OwnersMany", e.OwnersMany(com))
}

func (e *EconomyServer) ownersOneRoute(w http.ResponseWriter, b *body) {
	coo := readItem[CanOwnOne](b)

	if b.refused(w) {
		return
	}

	writeSerialised(w, "OwnersOne", e.OwnersOne(coo))
}

func (e *EconomyServer) packageContentsRoute(w http.ResponseWriter, b *body) {
	src := readItem[PackageSource](b)

	if b.refused(w) {
		return
	}

	writeSerialised(w, "package contents", Items{
		One: e.PackageContents(src),
	})
}

func (e *EconomyServer) packageItemsRoute(w http.ResponseWriter, b *body) {
	writeSerialised(w, "package items", Items{
		One: e.PackageItems(),
	})
}

func (e *EconomyServer) placeInventoryRoute(w http.ResponseWriter, b *body) {
	u := readItem[User](b)

	if b.refused(w) {
		return
	}

	w.Header().Set("X-Place-Limit", strconv.Itoa(PlaceLimit))
	writeSerialised(w, "place inventory", Items{
		One: e.PlaceInventory(u),
	})
}

func (e *EconomyServer) placeOwnersRoute(w http.ResponseWriter, b *body) {
	var ids []uint32
	data, err := io.ReadAll(b.r)
	if err != nil || json.Unmarshal(data, &ids) != nil || ids == nil {
		fail(w, http.StatusBadRequest, "invalid place IDs")
		return
	}

	owners := make(map[uint32]string, len(ids))
	for _, id := range ids {
		for owner := range e.OwnersOne(NewPlace(id)) {
			if user, ok := owner.(User); ok {
				owners[id] = user.Id
				break
			}
		}
	}

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(owners)
}

// writeTransfers writes transfer history to the response.
func writeTransfers(w http.ResponseWriter, history []TransferWithID) {
	for _, t := range history {
		if err := t.Serialise(w); err != nil {
			fail(w, http.StatusInternalServerError, "serialise transfer: %v", err)
			return
		}
	}
}

func (e *EconomyServer) historyOwnerRoute(w http.ResponseWriter, b *body) {
	n := b.historyLimit()
	o := readItem[Owner](b)

	if b.refused(w) {
		return
	}

	history, err := e.TransferHistoryOwner(n, o)
	if err != nil {
		fail(w, http.StatusInternalServerError, "fetch transfer history: %v", err)
		return
	}

	writeTransfers(w, history)
}

func (e *EconomyServer) historyRoute(w http.ResponseWriter, b *body) {
	n := b.historyLimit()

	if b.refused(w) {
		return
	}

	history, err := e.TransferHistory(n)
	if err != nil {
		fail(w, http.StatusInternalServerError, "fetch transfer history: %v", err)
		return
	}

	writeTransfers(w, history)
}
