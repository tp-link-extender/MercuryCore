package main

import (
	. "Economy/ledger"
	"bytes"
	"crypto/sha256"
	"crypto/subtle"
	"encoding/binary"
	"errors"
	"flag"
	"fmt"
	"io"
	"net/http"
	"os"
	"reflect"
	"regexp"
	"strconv"
	"strings"
	"time"

	c "github.com/TwiN/go-color"
)

type (
	CustomResponseWriter struct {
		http.ResponseWriter

		statusCode int
	}

	EconomyServer struct {
		*Economy
	}
)

const (
	maxRequestBodyBytes = 1 << 20 // 1 MiB
	maxHistoryEntries = 1000
	bearerPrefix = "Bearer "
	minKeyLength = 16

	// logTimeFormat is the timestamp layout every Economy service log line uses, matching the Orbiter: 2026-12-08 22:09:11
	logTimeFormat = "2006-01-02 15:04:05"
)

// Keys shipped in example files, which must never be accepted as real keys
var placeholderKeys = map[string]struct{}{
	"password": {},
	"change-me": {},
	"change-me-to-a-long-random-key": {},
	"replace-me-with-a-long-random-key": {},
}

// usableKey reports whether a configured key is long enough and isn't an example value.
func usableKey(key string) bool {
	// checked first, as some entries are long enough to pass the length check
	if _, placeholder := placeholderKeys[key]; placeholder {
		return false
	}

	return len(key) >= minKeyLength
}

// routes are kept in step with the Route union in client/api.ts
var routes = []struct {
	path string
	h func(*EconomyServer, http.ResponseWriter, *http.Request)
}{
	{"ownsOne", (*EconomyServer).ownsOneRoute},
	{"ownsMany", (*EconomyServer).ownsManyRoute},
	{"ownersOne", (*EconomyServer).ownersOneRoute},
	{"ownersMany", (*EconomyServer).ownersManyRoute},
	{"countOwnersOne", (*EconomyServer).countOwnersOneRoute},
	{"countOwnersMany", (*EconomyServer).countOwnersManyRoute},
	{"inventory", (*EconomyServer).inventoryRoute},
	{"placeInventory", (*EconomyServer).placeInventoryRoute},
	{"balance", (*EconomyServer).balanceRoute},
	{"prices", (*EconomyServer).pricesRoute},
	{"stipend", (*EconomyServer).stipendRoute},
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

func (w *CustomResponseWriter) WriteHeader(code int) {
	w.statusCode = code

	w.ResponseWriter.WriteHeader(code)
}

// fail writes a formatted error response.
func fail(w http.ResponseWriter, status int, format string, args ...any) {
	http.Error(w, fmt.Sprintf(format, args...), status)
}

// readHistoryLimit reads how many transfers to return, refusing more than the service keeps.
func readHistoryLimit(w http.ResponseWriter, r *http.Request) (uint32, bool) {
	n, err := DeserialiseUint32(r.Body)
	if err != nil {
		fail(w, http.StatusBadRequest, "decode number: %v", err)
		return 0, false
	}

	if n > maxHistoryEntries {
		fail(w, http.StatusBadRequest, "history limit is %d", maxHistoryEntries)
		return 0, false
	}

	return n, true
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

func (e *EconomyServer) historyRoute(w http.ResponseWriter, r *http.Request) {
	n, ok := readHistoryLimit(w, r)
	if !ok {
		return
	}

	history, err := e.TransferHistory(n)
	if err != nil {
		fail(w, http.StatusInternalServerError, "fetch transfer history: %v", err)
		return
	}

	writeTransfers(w, history)
}

// pricesRoute returns the service's configured prices so clients can display exactly what will be charged. Prices are uint64 quantities, so this is returned as 6 consecutive big-endian uint64s in a fixed order.
func (e *EconomyServer) pricesRoute(w http.ResponseWriter, r *http.Request) {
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

func colourCode(cs int) string {
	scs := strconv.Itoa(cs)

	if cs >= 500 {
		return c.InRed(scs)
	}

	if cs >= 400 {
		return c.InYellow(scs)
	}

	return c.InGreen(scs)
}

// itemTypeName is %T for type parameters: %T on a zero value prints <nil> when T is instantiated with an interface (nil interface = no dynamic type).
func itemTypeName[T any]() string {
	return reflect.TypeFor[T]().String()
}

func getItem[T Item](w http.ResponseWriter, r *http.Request) (t T, ok bool) {
	oi, err := DeserialiseItem(r.Body)
	if err != nil {
		fail(w, http.StatusBadRequest, "decode %s: %v", itemTypeName[T](), err)
		return
	}

	o, ok := oi.(T)
	if !ok {
		fail(w, http.StatusBadRequest, "item is not %s: %T", itemTypeName[T](), oi)
		return
	}

	return o, true
}

// getUint64 decodes one uint64 from the request body, failing the request with the given label.
func getUint64(w http.ResponseWriter, r *http.Request, label string) (uint64, bool) {
	n, err := DeserialiseUint64(r.Body)
	if err != nil {
		fail(w, http.StatusBadRequest, "decode %s: %v", label, err)
		return 0, false
	}

	return n, true
}

// readPackageComponents reads a component count and that many package components from the request body.
func readPackageComponents(w http.ResponseWriter, r *http.Request) ([]PackageComponent, bool) {
	count, err := DeserialiseUint32(r.Body)
	if err != nil {
		fail(w, http.StatusBadRequest, "decode component count: %v", err)
		return nil, false
	}

	if count > MaxCollectionEntries {
		fail(w, http.StatusBadRequest, "component count %d exceeds limit %d", count, MaxCollectionEntries)
		return nil, false
	}

	comps := make([]PackageComponent, 0, count)

	for index := range count {
		i, err := DeserialiseItem(r.Body)
		if err != nil {
			fail(w, http.StatusBadRequest, "decode component %d: %v", index, err)
			return nil, false
		}

		c, ok := i.(PackageComponent)
		if !ok {
			fail(w, http.StatusBadRequest, "component %d is not a package component: %T", index, i)
			return nil, false
		}

		comps = append(comps, c)
	}

	return comps, true
}

func (e *EconomyServer) balanceRoute(w http.ResponseWriter, r *http.Request) {
	o, ok := getItem[Owner](w, r)
	if !ok {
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

// purchaseKeyPattern is a lowercase UUID. Only one spelling is accepted, so the same key can't be sent in a form that looks new.
var purchaseKeyPattern = regexp.MustCompile(`^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$`)

// purchaseRoute buys from any source under a key chosen by the caller. Sending the same purchase again acknowledges the original.
func (e *EconomyServer) purchaseRoute(w http.ResponseWriter, r *http.Request) {
	u, ok := getItem[User](w, r)
	if !ok {
		return
	}

	src, ok := getItem[Source](w, r)
	if !ok {
		return
	}

	priceEach, ok := getUint64(w, r, "priceEach")
	if !ok {
		return
	}

	qty, ok := getUint64(w, r, "quantity")
	if !ok {
		return
	}

	key, err := io.ReadAll(r.Body)
	if err != nil || !purchaseKeyPattern.Match(key) {
		fail(w, http.StatusBadRequest, "invalid purchase key")
		return
	}

	if _, err := e.Purchase(u, src, Quantity(priceEach), Quantity(qty), string(key)); err != nil {
		if errors.Is(err, ErrPurchaseKeyReused) {
			fail(w, http.StatusConflict, "%v", err)
			return
		}

		fail(w, http.StatusBadRequest, "purchase error: %v", err)
		return
	}

	w.WriteHeader(http.StatusNoContent)
}

func (e *EconomyServer) buyLimitedAssetRoute(w http.ResponseWriter, r *http.Request) {
	u, ok := getItem[User](w, r)
	if !ok {
		return
	}

	src, ok := getItem[LimitedSource](w, r)
	if !ok {
		return
	}

	priceEach, ok := getUint64(w, r, "priceEach")
	if !ok {
		return
	}

	qty, ok := getUint64(w, r, "quantity")
	if !ok {
		return
	}

	if _, _, err := e.BuyLimitedAsset(u, src, Quantity(priceEach), Quantity(qty)); err != nil {
		fail(w, http.StatusBadRequest, "buy limited asset error: %v", err)
		return
	}

	w.WriteHeader(http.StatusNoContent)
}

func (e *EconomyServer) buyPackageRoute(w http.ResponseWriter, r *http.Request) {
	u, ok := getItem[User](w, r)
	if !ok {
		return
	}

	src, ok := getItem[PackageSource](w, r)
	if !ok {
		return
	}

	price, ok := getUint64(w, r, "price")
	if !ok {
		return
	}

	if _, _, err := e.BuyPackage(u, src, Quantity(price)); err != nil {
		fail(w, http.StatusBadRequest, "buy package error: %v", err)
		return
	}

	w.WriteHeader(http.StatusNoContent)
}

func (e *EconomyServer) buyUnlimitedAssetRoute(w http.ResponseWriter, r *http.Request) {
	u, ok := getItem[User](w, r)
	if !ok {
		return
	}

	src, ok := getItem[UnlimitedSource](w, r)
	if !ok {
		return
	}

	price, ok := getUint64(w, r, "price")
	if !ok {
		return
	}

	if _, _, err := e.BuyUnlimitedAsset(u, src, Quantity(price)); err != nil {
		fail(w, http.StatusBadRequest, "buy unlimited asset error: %v", err)
		return
	}

	// really I don't think there's a need to return any actual data here
	w.WriteHeader(http.StatusNoContent)
}

func (e *EconomyServer) countOwnersManyRoute(w http.ResponseWriter, r *http.Request) {
	com, ok := getItem[CanOwnMany](w, r)
	if !ok {
		return
	}

	fmt.Fprintf(w, "%d", e.CountOwnersMany(com))
}

func (e *EconomyServer) countOwnersOneRoute(w http.ResponseWriter, r *http.Request) {
	coo, ok := getItem[CanOwnOne](w, r)
	if !ok {
		return
	}

	fmt.Fprintf(w, "%d", e.CountOwnersOne(coo))
}

func (e *EconomyServer) createGroupRoute(w http.ResponseWriter, r *http.Request) {
	u, ok := getItem[User](w, r)
	if !ok {
		return
	}

	g, _, err := e.CreateGroup(u)
	if err != nil {
		fail(w, http.StatusBadRequest, "create group error: %v", err)
		return
	}

	SerialiseString(g, w)
}

// acknowledgeCreated answers a creation whose ID the Site chose. A retry after a lost response must acknowledge what this user already paid for.
func (e *EconomyServer) acknowledgeCreated(w http.ResponseWriter, u User, item CanOwnOne, err error) {
	if err != nil && !e.OwnsOne(u, item) {
		if errors.Is(err, ErrPlaceLimit) {
			fail(w, http.StatusConflict, "%v", err)
			return
		}

		fail(w, http.StatusBadRequest, "create %v error: %v", item, err)

		return
	}

	w.WriteHeader(http.StatusNoContent)
}

// nineDigits reports whether an ID is in the range the Economy issues.
func nineDigits(id uint32) bool {
	return id >= 100_000_000 && id < 1_000_000_000
}

var groupIDPattern = regexp.MustCompile(`^[0-9a-z]{20}$`)

func (e *EconomyServer) createGroupAtRoute(w http.ResponseWriter, r *http.Request) {
	u, ok := getItem[User](w, r)
	if !ok {
		return
	}

	g, ok := getItem[Group](w, r)
	if !ok {
		return
	}

	if !groupIDPattern.MatchString(g.ID()) {
		fail(w, http.StatusBadRequest, "expected a group id of 20 lowercase letters and digits")
		return
	}

	_, err := e.CreateGroupAt(u, g)
	e.acknowledgeCreated(w, u, g, err)
}

func (e *EconomyServer) createUnlimitedSourceAtRoute(w http.ResponseWriter, r *http.Request) {
	u, ok := getItem[User](w, r)
	if !ok {
		return
	}

	src, ok := getItem[UnlimitedSource](w, r)
	if !ok {
		return
	}

	if !nineDigits(src.ID()) {
		fail(w, http.StatusBadRequest, "expected a 9-digit source id")
		return
	}

	_, err := e.CreateUnlimitedSourceAt(u, src)
	e.acknowledgeCreated(w, u, src, err)
}

func (e *EconomyServer) createLimitedSourceRoute(w http.ResponseWriter, r *http.Request) {
	u, ok := getItem[User](w, r)
	if !ok {
		return
	}

	qty, ok := getUint64(w, r, "stock quantity")
	if !ok {
		return
	}

	// again wdc about the tid because we'll probably be redirecting and the src is what we actually want
	src, _, err := e.CreateLimitedSource(u, Quantity(qty))
	if err != nil {
		fail(w, http.StatusBadRequest, "create limited source error: %v", err)
		return
	}

	SerialiseNumeric(src, w)
}

func (e *EconomyServer) createPackageSourceImpl(w http.ResponseWriter, r *http.Request, create func(User, []PackageComponent) (PackageSource, TransferID, error)) {
	u, ok := getItem[User](w, r)
	if !ok {
		return
	}

	comps, ok := readPackageComponents(w, r)
	if !ok {
		return
	}

	src, _, err := create(u, comps)
	if err != nil {
		fail(w, http.StatusBadRequest, "create package source error: %v", err)
		return
	}

	SerialiseNumeric(src, w)
}

func (e *EconomyServer) createPackageSourceRoute(w http.ResponseWriter, r *http.Request) {
	e.createPackageSourceImpl(w, r, e.CreatePackageSource)
}

// createPackageSourceFreeRoute hands out a package source without charging. The caller must have authorised a staff member (permission level 3+), since the Economy has no permission model.
func (e *EconomyServer) createPackageSourceFreeRoute(w http.ResponseWriter, r *http.Request) {
	e.createPackageSourceImpl(w, r, e.CreatePackageSourceFree)
}

func (e *EconomyServer) createPlaceAtImpl(w http.ResponseWriter, r *http.Request, create func(User, Place) (TransferID, error)) {
	u, ok := getItem[User](w, r)
	if !ok {
		return
	}
	p, ok := getItem[Place](w, r)
	if !ok {
		return
	}
	if !nineDigits(p.ID()) {
		fail(w, http.StatusBadRequest, "expected a 9-digit place id")
		return
	}

	_, err := create(u, p)
	e.acknowledgeCreated(w, u, p, err)
}

func (e *EconomyServer) createPlaceAtRoute(w http.ResponseWriter, r *http.Request) {
	e.createPlaceAtImpl(w, r, e.CreatePlaceAt)
}

func (e *EconomyServer) createPlaceAtUnlimitedRoute(w http.ResponseWriter, r *http.Request) {
	e.createPlaceAtImpl(w, r, e.CreatePlaceAtUnlimited)
}

func (e *EconomyServer) createPlaceRoute(w http.ResponseWriter, r *http.Request) {
	u, ok := getItem[User](w, r)
	if !ok {
		return
	}

	p, _, err := e.CreatePlace(u)
	if err != nil {
		if errors.Is(err, ErrPlaceLimit) {
			fail(w, http.StatusConflict, "%v", err)
			return
		}
		fail(w, http.StatusBadRequest, "create place error: %v", err)
		return
	}

	SerialiseNumeric(p, w)
}

func (e *EconomyServer) createUnlimitedSourceImpl(w http.ResponseWriter, r *http.Request, create func(User) (UnlimitedSource, TransferID, error)) {
	u, ok := getItem[User](w, r)
	if !ok {
		return
	}

	src, _, err := create(u)
	if err != nil {
		fail(w, http.StatusBadRequest, "create unlimited source error: %v", err)
		return
	}

	SerialiseNumeric(src, w)
}

func (e *EconomyServer) createUnlimitedSourceRoute(w http.ResponseWriter, r *http.Request) {
	e.createUnlimitedSourceImpl(w, r, e.CreateUnlimitedSource)
}

// Site checks permission to upload the asset type before requesting a free source.
func (e *EconomyServer) createUnlimitedSourceFreeRoute(w http.ResponseWriter, r *http.Request) {
	e.createUnlimitedSourceImpl(w, r, e.CreateUnlimitedSourceFree)
}

func (e *EconomyServer) createModelSourceRoute(w http.ResponseWriter, r *http.Request) {
	u, ok := getItem[User](w, r)
	if !ok {
		return
	}
	started, ok := getUint64(w, r, "model transfer time")
	if !ok {
		return
	}
	publication, err := io.ReadAll(io.LimitReader(r.Body, 37))
	if err != nil || len(publication) != 36 || started == 0 {
		fail(w, http.StatusBadRequest, "invalid model transfer")
		return
	}
	src, err := e.CreateModelSource(u, started, string(publication))
	if err != nil {
		fail(w, http.StatusBadRequest, "create model source error: %v", err)
		return
	}
	SerialiseNumeric(src, w)
}

func (e *EconomyServer) historyOwnerRoute(w http.ResponseWriter, r *http.Request) {
	n, ok := readHistoryLimit(w, r)
	if !ok {
		return
	}

	o, ok := getItem[Owner](w, r)
	if !ok {
		return
	}

	history, err := e.TransferHistoryOwner(n, o)
	if err != nil {
		fail(w, http.StatusInternalServerError, "fetch transfer history: %v", err)
		return
	}

	writeTransfers(w, history)
}

func (e *EconomyServer) placeInventoryRoute(w http.ResponseWriter, r *http.Request) {
	u, ok := getItem[User](w, r)
	if !ok {
		return
	}

	w.Header().Set("X-Place-Limit", strconv.Itoa(PlaceLimit))
	if err := serialiseItemsOne(e.PlaceInventory(u), w); err != nil {
		fail(w, http.StatusInternalServerError, "serialise place inventory: %v", err)
	}
}

func (e *EconomyServer) inventoryRoute(w http.ResponseWriter, r *http.Request) {
	o, ok := getItem[Owner](w, r) // oh ok
	if !ok {
		return
	}

	if err := e.Inventory(o).Serialise(w); err != nil {
		fail(w, http.StatusInternalServerError, "serialise inventory: %v", err)
		return
	}
}

func (e *EconomyServer) ownersManyRoute(w http.ResponseWriter, r *http.Request) {
	com, ok := getItem[CanOwnMany](w, r)
	if !ok {
		return
	}

	if err := e.OwnersMany(com).Serialise(w); err != nil {
		fail(w, http.StatusInternalServerError, "serialise OwnersMany: %v", err)
		return
	}
}

func (e *EconomyServer) ownersOneRoute(w http.ResponseWriter, r *http.Request) {
	coo, ok := getItem[CanOwnOne](w, r)
	if !ok {
		return
	}

	if err := e.OwnersOne(coo).Serialise(w); err != nil {
		fail(w, http.StatusInternalServerError, "serialise OwnersOne: %v", err)
		return
	}
}

func (e *EconomyServer) ownsManyRoute(w http.ResponseWriter, r *http.Request) {
	o, ok := getItem[Owner](w, r)
	if !ok {
		return
	}

	com, ok := getItem[CanOwnMany](w, r)
	if !ok {
		return
	}

	fmt.Fprintf(w, "%d", e.OwnsMany(o, com))
}

func (e *EconomyServer) ownsOneRoute(w http.ResponseWriter, r *http.Request) {
	o, ok := getItem[Owner](w, r)
	if !ok {
		return
	}

	coo, ok := getItem[CanOwnOne](w, r)
	if !ok {
		return
	}

	w.Write([]byte{b2i(e.OwnsOne(o, coo))})
}

// we'll expose MintCurrency some other time

func (e *EconomyServer) stipendRoute(w http.ResponseWriter, r *http.Request) {
	u, ok := getItem[User](w, r)
	if !ok {
		return
	}

	// wdc about the tid (what would we even do with it in where this API is called from??)
	if _, err := e.Stipend(u); err != nil {
		if err == ErrStipendNotReady {
			fail(w, http.StatusTooManyRequests, "%s", ErrStipendNotReady) // we're not using 425
			return
		}

		fail(w, http.StatusBadRequest, "stipend error: %v", err)

		return
	}

	w.WriteHeader(http.StatusNoContent)
}

// logLine prints one timestamped service log line
func logLine(txt string) {
	fmt.Printf("%s %s\n", time.Now().Format(logTimeFormat), txt)
}

func loggingHandler(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		t := time.Now().Format(logTimeFormat)

		bodyBytes, err := io.ReadAll(http.MaxBytesReader(w, r.Body, maxRequestBodyBytes))
		if err != nil {
			status := http.StatusBadRequest

			if _, ok := errors.AsType[*http.MaxBytesError](err); ok {
				status = http.StatusRequestEntityTooLarge
			}

			crw := &CustomResponseWriter{
				ResponseWriter: w,
				statusCode: status,
			}

			http.Error(crw, http.StatusText(status), status)
			fmt.Printf("%s %s %s\n", c.InGray(t), colourCode(status), c.InBlue(r.URL.Path))
			logLine(c.InRed(fmt.Sprintf("Failed to read request body: %v", err)))

			return
		}

		// The body is read so MaxBytesReader can enforce the limit, then handed back to the handler from memory. It is not logged: a 1 MiB body would become several MiB of log text, and bodies contain user and asset ids
		r.Body = io.NopCloser(bytes.NewReader(bodyBytes))
		crw := &CustomResponseWriter{
			ResponseWriter: w,
			statusCode: http.StatusOK,
		}

		next.ServeHTTP(crw, r)

		cs := crw.statusCode
		code := colourCode(cs)

		fmt.Printf("%s %s %s\n", c.InGray(t), code, c.InBlue(r.URL.Path))
	})
}

func registerRoutes(mux *http.ServeMux, es *EconomyServer) {
	for _, r := range routes {
		mux.HandleFunc("POST /"+r.path, func(w http.ResponseWriter, req *http.Request) {
			r.h(es, w, req)
		})
	}
}

// requireEconomyKey rejects every request that doesn't carry the shared secret.
// Digests are compared instead of raw keys so the comparison is constant time and doesn't leak the key's length.
func requireEconomyKey(key string, next http.Handler) http.Handler {
	expected := sha256.Sum256([]byte(key))

	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		token, ok := strings.CutPrefix(r.Header.Get("Authorization"), bearerPrefix)
		if ok {
			supplied := sha256.Sum256([]byte(token))
			ok = subtle.ConstantTimeCompare(supplied[:], expected[:]) == 1
		}

		if !ok {
			w.Header().Set("WWW-Authenticate", `Bearer realm="economy"`)
			http.Error(w, "Unauthorised", http.StatusUnauthorized)

			return
		}

		next.ServeHTTP(w, r)
	})
}

func main() {
	dbPath := flag.String("db", "mydb.db", "path to the ledger database")
	addr := flag.String("addr", "127.0.0.1:2009", "address to listen on")

	flag.Parse()

	key := os.Getenv("ECONOMY_KEY")
	if key == "" {
		logLine(c.InRed("ECONOMY_KEY is not set. Set it to the same value as the Site's ECONOMY_KEY."))
		os.Exit(1)
	}

	if !usableKey(key) {
		logLine(c.InRed(fmt.Sprintf("ECONOMY_KEY must be at least %d characters and not an example value. Generate one with `openssl rand -hex 32` and set it to the same value as the Site's ECONOMY_KEY.", minKeyLength)))
		os.Exit(1)
	}

	l, err := NewLedger(*dbPath)
	if err != nil {
		panic(err)
	}

	defer l.Close()

	logLine("Database opened successfully")
	fmt.Println()

	const clothingUploadPrice = 10
	e := NewEconomy(l, 10, 10, 100, clothingUploadPrice, 10, 10, time.Hour*12)

	if history, err := e.TransferHistory(10); err == nil {
		logLine("Recent transfer history:")

		for _, t := range history {
			fmt.Printf("- %s\n", t.Transfer)
		}

		fmt.Println()
	} else {
		logLine(fmt.Sprintf("Error fetching transfer history: %v", err))
	}

	registerRoutes(http.DefaultServeMux, &EconomyServer{e})
	logLine(c.InGreen(fmt.Sprintf("~ Economy service is up on %s (ledger %s) ~", *addr, *dbPath))) // 03/Jan/2009 Chancellor on brink of second bailout for banks

	// Explicit timeouts stop a client holding connections open, which the default server allows
	server := &http.Server{
		Addr: *addr,
		Handler: requireEconomyKey(key, loggingHandler(http.DefaultServeMux)),
		ReadHeaderTimeout: 5 * time.Second,
		ReadTimeout: 30 * time.Second,
		WriteTimeout: 60 * time.Second,
		IdleTimeout: 2 * time.Minute,
		MaxHeaderBytes: 1 << 20,
	}

	if err := server.ListenAndServe(); err != nil {
		logLine(c.InRed("Failed to start server: " + err.Error()))
		os.Exit(1)
	}
}

// serialiseItemsOne writes an ItemsOne as a full Items payload. ItemsOne.Serialise on its own only emits the One section, which leaves the trailing ItemsMany length off the end and makes the response unparseable.
func serialiseItemsOne(items ItemsOne, w io.Writer) error {
	return Items{
		One: items,
	}.Serialise(w)
}

func (e *EconomyServer) packageContentsRoute(w http.ResponseWriter, r *http.Request) {
	src, ok := getItem[PackageSource](w, r)
	if !ok {
		return
	}

	if err := serialiseItemsOne(e.PackageContents(src), w); err != nil {
		fail(w, http.StatusInternalServerError, "serialise package contents: %v", err)
		return
	}
}

func (e *EconomyServer) limitedSourcesRoute(w http.ResponseWriter, r *http.Request) {
	if err := serialiseItemsOne(e.LimitedSources(), w); err != nil {
		fail(w, http.StatusInternalServerError, "serialise limited sources: %v", err)
	}
}

func (e *EconomyServer) packageItemsRoute(w http.ResponseWriter, r *http.Request) {
	if err := serialiseItemsOne(e.PackageItems(), w); err != nil {
		fail(w, http.StatusInternalServerError, "serialise package items: %v", err)
		return
	}
}
