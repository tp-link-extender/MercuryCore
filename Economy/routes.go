package main

import (
	"encoding/binary"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"regexp"
	"strconv"

	. "Economy/ledger"
)

var (
	// routes are kept in step with the Route union in client/api.ts
	routes = []struct {
		path string
		h func(*EconomyServer, http.ResponseWriter, *body)
	}{
		{
			path: "ownsOne",
			h: (*EconomyServer).ownsOneRoute,
		},
		{
			path: "ownsMany",
			h: (*EconomyServer).ownsManyRoute,
		},
		{
			path: "ownersOne",
			h: (*EconomyServer).ownersOneRoute,
		},
		{
			path: "ownersMany",
			h: (*EconomyServer).ownersManyRoute,
		},
		{
			path: "countOwnersOne",
			h: (*EconomyServer).countOwnersOneRoute,
		},
		{
			path: "countSales",
			h: (*EconomyServer).countSalesRoute,
		},
		{
			path: "countOwnersMany",
			h: (*EconomyServer).countOwnersManyRoute,
		},
		{
			path: "inventory",
			h: (*EconomyServer).inventoryRoute,
		},
		{
			path: "inventoryCopies",
			h: (*EconomyServer).inventoryCopiesRoute,
		},
		{
			path: "placeInventory",
			h: (*EconomyServer).placeInventoryRoute,
		},
		{
			path: "assetCreators",
			h: (*EconomyServer).assetCreatorsRoute,
		},
		{
			path: "placeOwners",
			h: (*EconomyServer).placeOwnersRoute,
		},
		{
			path: "balance",
			h: (*EconomyServer).balanceRoute,
		},
		{
			path: "prices",
			h: (*EconomyServer).pricesRoute,
		},
		{
			path: "stipend",
			h: (*EconomyServer).stipendRoute,
		},
		{
			path: "createStaffLimited",
			h: (*EconomyServer).createStaffLimitedRoute,
		},
		{
			path: "editLimitedChecked",
			h: (*EconomyServer).editLimitedRoute,
		},
		{
			path: "resellers",
			h: (*EconomyServer).resellersRoute,
		},
		{
			path: "trades",
			h: (*EconomyServer).tradesRoute,
		},
		{
			path: "closeTrades",
			h: (*EconomyServer).closeTradesRoute,
		},
		{
			path: "tradeInventory",
			h: (*EconomyServer).tradeInventoryRoute,
		},
		{
			path: "tradeValues",
			h: (*EconomyServer).tradeValuesRoute,
		},
		{
			path: "changeTrade",
			h: (*EconomyServer).changeTradeRoute,
		},
		{
			path: "listCopy",
			h: (*EconomyServer).listCopyRoute,
		},
		{
			path: "cancelResale",
			h: (*EconomyServer).cancelResaleRoute,
		},
		{
			path: "buyResale",
			h: (*EconomyServer).buyResaleRoute,
		},
		{
			path: "limitedListings",
			h: (*EconomyServer).limitedListingsRoute,
		},
		{
			path: "createLimitedSource",
			h: (*EconomyServer).createLimitedSourceRoute,
		},
		{
			path: "createUnlimitedSource",
			h: (*EconomyServer).createUnlimitedSourceRoute,
		},
		// The caller must have authorised a staff member (permission level 3+): the Economy has no permission model and only the shared key protects this route.
		{
			path: "createUnlimitedSourceFree",
			h: (*EconomyServer).createUnlimitedSourceFreeRoute,
		},
		{
			path: "createModelSource",
			h: (*EconomyServer).createModelSourceRoute,
		},
		{
			path: "createPlace",
			h: (*EconomyServer).createPlaceRoute,
		},
		{
			path: "createStarterPlace",
			h: (*EconomyServer).createStarterPlaceRoute,
		},
		{
			path: "createPlaceAt",
			h: (*EconomyServer).createPlaceAtRoute,
		},
		// The Site verifies administrator permissions.
		{
			path: "createPlaceAtUnlimited",
			h: (*EconomyServer).createPlaceAtUnlimitedRoute,
		},
		{
			path: "createGroup",
			h: (*EconomyServer).createGroupRoute,
		},
		{
			path: "createGroupAt",
			h: (*EconomyServer).createGroupAtRoute,
		},
		{
			path: "createUnlimitedSourceAt",
			h: (*EconomyServer).createUnlimitedSourceAtRoute,
		},
		// The Site buys through purchase, which is safe to retry. The buy routes are kept for older clients.
		{
			path: "purchase",
			h: (*EconomyServer).purchaseRoute,
		},
		{
			path: "buyUnlimitedAsset",
			h: (*EconomyServer).buyUnlimitedAssetRoute,
		},
		{
			path: "buyLimitedAsset",
			h: (*EconomyServer).buyLimitedAssetRoute,
		},
		{
			path: "createPackageSource",
			h: (*EconomyServer).createPackageSourceRoute,
		},
		// The caller must have authorised a staff member (permission level 3+): the Economy has no permission model and only the shared key protects this route.
		{
			path: "createPackageSourceFree",
			h: (*EconomyServer).createPackageSourceFreeRoute,
		},
		{
			path: "buyPackage",
			h: (*EconomyServer).buyPackageRoute,
		},
		{
			path: "packageContents",
			h: (*EconomyServer).packageContentsRoute,
		},
		{
			path: "limitedSources",
			h: (*EconomyServer).limitedSourcesRoute,
		},
		{
			path: "packageItems",
			h: (*EconomyServer).packageItemsRoute,
		},
		{
			path: "history",
			h: (*EconomyServer).historyRoute,
		},
		{
			path: "wardrobe",
			h: (*EconomyServer).wardrobeRoute,
		},
		{
			path: "historyOwner",
			h: (*EconomyServer).historyOwnerRoute,
		},
	}
	// purchaseKeyPattern is a lowercase UUID. Only one spelling is accepted, so the same key can't be sent in a form that looks new.
	purchaseKeyPattern = regexp.MustCompile("^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$")
	groupIDPattern = regexp.MustCompile("^[0-9a-z]{20}$")
)

func (s *EconomyServer) balanceRoute(w http.ResponseWriter, b *body) {
	o := readItem[Owner](b)

	if b.refused(w) {
		return
	}

	if u, ok := o.(User); ok {
		balance, nextStipend := s.BalanceWithStipend(u)

		w.Header().Set("X-Next-Stipend-At", strconv.FormatInt(max(0, nextStipend.UnixMilli()), 10))
		fmt.Fprintf(w, "%d", balance)

		return
	}

	fmt.Fprintf(w, "%d", s.Balance(o))
}

func (s *EconomyServer) countOwnersManyRoute(w http.ResponseWriter, b *body) {
	com := readItem[CanOwnMany](b)

	if b.refused(w) {
		return
	}

	fmt.Fprintf(w, "%d", s.CountOwnersMany(com))
}

func (s *EconomyServer) countOwnersOneRoute(w http.ResponseWriter, b *body) {
	coo := readItem[CanOwnOne](b)

	if b.refused(w) {
		return
	}

	fmt.Fprintf(w, "%d", s.CountOwnersOne(coo))
}

func (s *EconomyServer) countSalesRoute(w http.ResponseWriter, b *body) {
	item := readItem[CanOwnOne](b)
	if b.refused(w) {
		return
	}

	count, err := s.CountSales(item)
	if err != nil {
		refuse(w, "count sales", err)
		return
	}
	fmt.Fprintf(w, "%d", count)
}

func (s *EconomyServer) ownsManyRoute(w http.ResponseWriter, b *body) {
	o := readItem[Owner](b)
	com := readItem[CanOwnMany](b)

	if b.refused(w) {
		return
	}

	fmt.Fprintf(w, "%d", s.OwnsMany(o, com))
}

// pricesRoute returns the service's configured prices so clients can display exactly what will be charged. Prices are uint64 quantities, so this is returned as 6 consecutive big-endian uint64s in a fixed order.
func (s *EconomyServer) pricesRoute(w http.ResponseWriter, b *body) {
	prices := []Quantity{
		s.PlacePrice,
		s.GroupPrice,
		s.LimitedSourcePrice,
		s.UnlimitedSourcePrice,
		s.PackageSourcePrice,
		s.StipendAmount,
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

func (s *EconomyServer) ownsOneRoute(w http.ResponseWriter, b *body) {
	o := readItem[Owner](b)
	coo := readItem[CanOwnOne](b)

	if b.refused(w) {
		return
	}

	w.Write({b2i(s.OwnsOne(o, coo))})
}

// fail writes a formatted error response.
func fail(w http.ResponseWriter, status int, format string, args ...any) {
	http.Error(w, fmt.Sprintf(format, args...), status)
}

func (s *EconomyServer) limitedListingsRoute(w http.ResponseWriter, b *body) {
	rows, err := s.LimitedListings()
	if err != nil {
		fail(w, http.StatusInternalServerError, "read sales: %v", err)
		return
	}

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(rows)
}

func readOwnerIDs(w http.ResponseWriter, b *body, kind string) []uint32 {
	var ids []uint32
	data, err := io.ReadAll(b.r)
	if err != nil || json.Unmarshal(data, &ids) != nil || ids == nil {
		fail(w, http.StatusBadRequest, "invalid %s IDs", kind)
		return nil
	}
	return ids
}

func (s *EconomyServer) assetCreatorsRoute(w http.ResponseWriter, b *body) {
	ids := readOwnerIDs(w, b, "asset")
	if ids == nil {
		return
	}

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(s.AssetCreators(ids))
}

func (s *EconomyServer) placeOwnersRoute(w http.ResponseWriter, b *body) {
	ids := readOwnerIDs(w, b, "place")
	if ids == nil {
		return
	}

	owners := make(map[uint32]string, len(ids))

	for _, id := range ids {
		for owner := range s.OwnersOne(NewPlace(id)) {
			if user, ok := owner.(User); ok {
				owners[id] = user.Id
				break
			}
		}
	}

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(owners)
}

// nineDigits reports whether an ID is in the range the Economy issues.
func nineDigits(id uint32) bool {
	return id >= 100_000_000 && id < 1_000_000_000
}

func readSale(b *body) LimitedSale {
	return {
		Enabled: b.uint32("enabled") == 1,
		Deadline: int64(b.uint64("deadline")),
		Revision: b.uint64("revision"),
	}
}

// refuse answers a request which the ledger turned down. Refusals that the Site handles separately have a status of their own.
func refuse(w http.ResponseWriter, action string, err error) {
	switch {
	case errors.Is(err, ErrPlaceLimit), errors.Is(err, ErrPurchaseKeyReused), errors.Is(err, ErrEditUnverified):
		fail(w, http.StatusConflict, "%v", err)
	case errors.Is(err, ErrStipendNotReady):
		fail(w, http.StatusTooManyRequests, "%v", err) // we're not using 425
	default:
		fail(w, http.StatusBadRequest, "%s error: %v", action, err)
	}
}

func (s *EconomyServer) inventoryCopiesRoute(w http.ResponseWriter, b *body) {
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

	copies, err := s.InventoryCopies(user, ids)
	if err != nil {
		refuse(w, "read inventory copies", err)
		return
	}

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(copies)
}

func (s *EconomyServer) resellersRoute(w http.ResponseWriter, b *body) {
	src := readItem[LimitedSource](b)
	user := readItem[User](b)

	if b.refused(w) {
		return
	}

	page, err := s.Resellers(src, user)
	if err != nil {
		refuse(w, "resellers", err)
		return
	}

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(page)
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
func (s *EconomyServer) acknowledgeCreated(w http.ResponseWriter, u User, item CanOwnOne, err error) {
	if err != nil && s.OwnsOne(u, item) {
		err = nil
	}

	if _, place := item.(Place); place && (errors.Is(err, ErrInsufficientQuantity) || errors.Is(err, ErrTradeFunds)) {
		fail(w, http.StatusPaymentRequired, "insufficient available currency")
		return
	}

	acknowledge(w, "create "+item.String(), err)
}

func (s *EconomyServer) buyLimitedAssetRoute(w http.ResponseWriter, b *body) {
	u := readItem[User](b)
	src := readItem[LimitedSource](b)
	priceEach := b.uint64("priceEach")
	qty := b.uint64("quantity")

	if b.refused(w) {
		return
	}

	_, _, err := s.BuyLimitedAsset(u, src, Quantity(priceEach), Quantity(qty))

	acknowledge(w, "buy limited asset", err)
}

func (s *EconomyServer) buyPackageRoute(w http.ResponseWriter, b *body) {
	u := readItem[User](b)
	src := readItem[PackageSource](b)
	price := b.uint64("price")

	if b.refused(w) {
		return
	}

	_, _, err := s.BuyPackage(u, src, Quantity(price))

	acknowledge(w, "buy package", err)
}

func (s *EconomyServer) buyUnlimitedAssetRoute(w http.ResponseWriter, b *body) {
	u := readItem[User](b)
	src := readItem[UnlimitedSource](b)
	price := b.uint64("price")

	if b.refused(w) {
		return
	}

	_, _, err := s.BuyUnlimitedAsset(u, src, Quantity(price))

	acknowledge(w, "buy unlimited asset", err)
}

func (s *EconomyServer) createGroupAtRoute(w http.ResponseWriter, b *body) {
	u := readItem[User](b)
	g := readItem[Group](b)

	if b.refused(w) {
		return
	}

	if !groupIDPattern.MatchString(g.ID()) {
		fail(w, http.StatusBadRequest, "expected a group id of 20 lowercase letters and digits")
		return
	}

	_, err := s.CreateGroupAt(u, g)

	s.acknowledgeCreated(w, u, g, err)
}

func (s *EconomyServer) createPlaceAtImpl(w http.ResponseWriter, b *body, create func(User, Place) (TransferID, error)) {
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

	s.acknowledgeCreated(w, u, p, err)
}

func (s *EconomyServer) createStarterPlaceRoute(w http.ResponseWriter, b *body) {
	s.createPlaceAtImpl(w, b, s.CreateStarterPlace)
}

func (s *EconomyServer) createPlaceAtRoute(w http.ResponseWriter, b *body) {
	s.createPlaceAtImpl(w, b, s.CreatePlaceAt)
}

func (s *EconomyServer) createPlaceAtUnlimitedRoute(w http.ResponseWriter, b *body) {
	s.createPlaceAtImpl(w, b, s.CreatePlaceAtUnlimited)
}

func (s *EconomyServer) createUnlimitedSourceAtRoute(w http.ResponseWriter, b *body) {
	u := readItem[User](b)
	src := readItem[UnlimitedSource](b)

	if b.refused(w) {
		return
	}

	if !nineDigits(src.ID()) {
		fail(w, http.StatusBadRequest, "expected a 9-digit source id")
		return
	}

	_, err := s.CreateUnlimitedSourceAt(u, src)

	s.acknowledgeCreated(w, u, src, err)
}

func (s *EconomyServer) editLimitedRoute(w http.ResponseWriter, b *body) {
	src := readItem[LimitedSource](b)
	qty := b.uint64("additional copies")
	sale := readSale(b)
	available := b.uint32("expected availability")
	sale.LastEdit = b.purchaseKey()

	if b.refused(w) {
		return
	}

	if available > 1 {
		fail(w, http.StatusBadRequest, "invalid expected availability")
		return
	}

	acknowledge(w, "edit limited", s.EditLimitedChecked(src, Quantity(qty), sale, available == 1))
}

func (s *EconomyServer) listCopyRoute(w http.ResponseWriter, b *body) {
	src := readItem[LimitedSource](b)
	user := readItem[User](b)
	serial := Quantity(b.uint64("copy number"))
	price := Quantity(b.uint64("price"))

	if b.refused(w) {
		return
	}

	acknowledge(w, "list limited copy", s.ListCopy(src, user, serial, price))
}

// purchaseRoute buys from any source under a key chosen by the caller. Sending the same purchase again acknowledges the original.
func (s *EconomyServer) purchaseRoute(w http.ResponseWriter, b *body) {
	u := readItem[User](b)
	src := readItem[Source](b)
	priceEach := b.uint64("priceEach")
	qty := b.uint64("quantity")
	key := b.purchaseKey()

	if b.refused(w) {
		return
	}

	_, err := s.Purchase(u, src, Quantity(priceEach), Quantity(qty), key)

	acknowledge(w, "purchase", err)
}

// we'll expose MintCurrency some other time
func (s *EconomyServer) stipendRoute(w http.ResponseWriter, b *body) {
	u := readItem[User](b)

	if b.refused(w) {
		return
	}

	// wdc about the tid (what would we even do with it in where this API is called from??)
	_, err := s.Stipend(u)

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

func (s *EconomyServer) createGroupRoute(w http.ResponseWriter, b *body) {
	u := readItem[User](b)

	if b.refused(w) {
		return
	}

	g, _, err := s.CreateGroup(u)

	answerCreated(w, "create group", g, err)
}

func (s *EconomyServer) createLimitedSourceRoute(w http.ResponseWriter, b *body) {
	u := readItem[User](b)
	qty := b.uint64("stock quantity")

	if b.refused(w) {
		return
	}

	// again wdc about the tid because we'll probably be redirecting and the src is what we actually want
	src, _, err := s.CreateLimitedSource(u, Quantity(qty))

	answerCreated(w, "create limited source", src, err)
}

func (s *EconomyServer) createModelSourceRoute(w http.ResponseWriter, b *body) {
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

	src, err := s.CreateModelSource(u, started, string(publication))

	answerCreated(w, "create model source", src, err)
}

func (*EconomyServer) createPackageSourceImpl(w http.ResponseWriter, b *body, create func(User, []PackageComponent) (PackageSource, TransferID, error)) {
	u := readItem[User](b)
	comps := b.packageComponents()

	if b.refused(w) {
		return
	}

	src, _, err := create(u, comps)

	answerCreated(w, "create package source", src, err)
}

// createPackageSourceFreeRoute hands out a package source without charging. The caller must have authorised a staff member (permission level 3+), since the Economy has no permission model.
func (s *EconomyServer) createPackageSourceFreeRoute(w http.ResponseWriter, b *body) {
	s.createPackageSourceImpl(w, b, s.CreatePackageSourceFree)
}

func (s *EconomyServer) createPackageSourceRoute(w http.ResponseWriter, b *body) {
	s.createPackageSourceImpl(w, b, s.CreatePackageSource)
}

func (s *EconomyServer) createPlaceRoute(w http.ResponseWriter, b *body) {
	u := readItem[User](b)

	if b.refused(w) {
		return
	}

	p, _, err := s.CreatePlace(u)

	answerCreated(w, "create place", p, err)
}

func (s *EconomyServer) createStaffLimitedRoute(w http.ResponseWriter, b *body) {
	u := readItem[User](b)
	qty := b.uint64("stock")
	sale := readSale(b)

	if b.refused(w) {
		return
	}

	src, err := s.CreateStaffLimited(u, Quantity(qty), sale)

	answerCreated(w, "create staff limited", src, err)
}

func (*EconomyServer) createUnlimitedSourceImpl(w http.ResponseWriter, b *body, create func(User) (UnlimitedSource, TransferID, error)) {
	u := readItem[User](b)

	if b.refused(w) {
		return
	}

	src, _, err := create(u)

	answerCreated(w, "create unlimited source", src, err)
}

// Site checks permission to upload the asset type before requesting a free source.
func (s *EconomyServer) createUnlimitedSourceFreeRoute(w http.ResponseWriter, b *body) {
	s.createUnlimitedSourceImpl(w, b, s.CreateUnlimitedSourceFree)
}

func (s *EconomyServer) createUnlimitedSourceRoute(w http.ResponseWriter, b *body) {
	s.createUnlimitedSourceImpl(w, b, s.CreateUnlimitedSource)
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

func resaleID(b *body) string {
	id, err := io.ReadAll(b.r)
	if err != nil || !groupIDPattern.Match(id) {
		b.fail("invalid listing ID")
	}

	return string(id)
}

func (s *EconomyServer) buyResaleRoute(w http.ResponseWriter, b *body) {
	src := readItem[LimitedSource](b)
	user := readItem[User](b)
	serial := Quantity(b.uint64("copy number"))
	price := Quantity(b.uint64("price"))
	id := resaleID(b)

	if b.refused(w) {
		return
	}

	acknowledge(w, "buy resale", s.BuyResale(src, user, serial, price, id))
}

func (s *EconomyServer) cancelResaleRoute(w http.ResponseWriter, b *body) {
	src := readItem[LimitedSource](b)
	user := readItem[User](b)
	serial := Quantity(b.uint64("copy number"))
	id := resaleID(b)

	if b.refused(w) {
		return
	}

	acknowledge(w, "cancel resale", s.CancelResale(src, user, serial, id))
}

// writeSerialised returns a collection. An ItemsOne has to be wrapped in Items, as on its own it leaves the ItemsMany length off the end, which makes the response unparseable.
func writeSerialised(w http.ResponseWriter, name string, v interface {
	Serialise(io.Writer) error
}) {
	if err := v.Serialise(w); err != nil {
		fail(w, http.StatusInternalServerError, "serialise %s: %v", name, err)
	}
}

func (s *EconomyServer) inventoryRoute(w http.ResponseWriter, b *body) {
	o := readItem[Owner](b)

	if b.refused(w) {
		return
	}

	writeSerialised(w, "inventory", s.Inventory(o))
}

func (s *EconomyServer) limitedSourcesRoute(w http.ResponseWriter, b *body) {
	writeSerialised(w, "limited sources", Items{
		One: s.LimitedSources(),
	})
}

func (s *EconomyServer) ownersManyRoute(w http.ResponseWriter, b *body) {
	com := readItem[CanOwnMany](b)

	if b.refused(w) {
		return
	}

	writeSerialised(w, "OwnersMany", s.OwnersMany(com))
}

func (s *EconomyServer) ownersOneRoute(w http.ResponseWriter, b *body) {
	coo := readItem[CanOwnOne](b)

	if b.refused(w) {
		return
	}

	writeSerialised(w, "OwnersOne", s.OwnersOne(coo))
}

func (s *EconomyServer) packageContentsRoute(w http.ResponseWriter, b *body) {
	src := readItem[PackageSource](b)

	if b.refused(w) {
		return
	}

	writeSerialised(w, "package contents", Items{
		One: s.PackageContents(src),
	})
}

func (s *EconomyServer) packageItemsRoute(w http.ResponseWriter, b *body) {
	writeSerialised(w, "package items", Items{
		One: s.PackageItems(),
	})
}

func (s *EconomyServer) placeInventoryRoute(w http.ResponseWriter, b *body) {
	u := readItem[User](b)

	if b.refused(w) {
		return
	}

	w.Header().Set("X-Starter-Place", "1")
	w.Header().Set("X-Place-Limit", strconv.Itoa(PlaceLimit))
	writeSerialised(w, "place inventory", Items{
		One: s.PlaceInventory(u),
	})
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

func (s *EconomyServer) wardrobeRoute(w http.ResponseWriter, b *body) {
	user := readItem[User](b)
	if b.refused(w) {
		return
	}
	result, err := s.Wardrobe(user)
	if err != nil {
		fail(w, http.StatusInternalServerError, "read wardrobe: %v", err)
		return
	}
	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(result)
}

func (s *EconomyServer) historyOwnerRoute(w http.ResponseWriter, b *body) {
	n := b.historyLimit()
	o := readItem[Owner](b)

	if b.refused(w) {
		return
	}

	history, err := s.TransferHistoryOwner(n, o)
	if err != nil {
		fail(w, http.StatusInternalServerError, "fetch transfer history: %v", err)
		return
	}

	writeTransfers(w, history)
}

func (s *EconomyServer) historyRoute(w http.ResponseWriter, b *body) {
	n := b.historyLimit()

	if b.refused(w) {
		return
	}

	history, err := s.TransferHistory(n)
	if err != nil {
		fail(w, http.StatusInternalServerError, "fetch transfer history: %v", err)
		return
	}

	writeTransfers(w, history)
}
