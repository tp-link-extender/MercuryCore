package main

import (
	"bytes"
	"encoding/binary"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/http/httptest"
	"path/filepath"
	"strconv"
	"strings"
	"sync"
	"testing"
	"time"

	. "Economy/ledger"
)

const testEconomyKey = "test-economy-key"

// The Economy service and the Orbiter share one log timestamp format
func TestLogTimeFormat(t *testing.T) {
	if got := time.Date(2_026, 12, 8, 22, 9, 11, 0, time.UTC).Format(logTimeFormat); got != "2026-12-08 22:09:11" {
		t.Fatalf("log timestamp = %q, want 2026-12-08 22:09:11", got)
	}
}

func TestReadItemRejectsMalformedBody(t *testing.T) {
	rec := httptest.NewRecorder()
	b := &body{
		r: strings.NewReader("not an item"),
	}

	readItem[User](b)

	if !b.refused(rec) {
		t.Fatalf("expected a truncated item to be rejected")
	}

	if rec.Code != http.StatusBadRequest {
		t.Fatalf("expected status 400, got %d", rec.Code)
	}
}

func TestReadItemRejectsWrongType(t *testing.T) {
	var buf bytes.Buffer

	SerialiseItem(Currency{
		Id: 1,
	}, &buf)

	rec := httptest.NewRecorder()
	b := &body{
		r: &buf,
	}

	readItem[User](b)

	if !b.refused(rec) {
		t.Fatalf("expected a currency to be rejected as a user")
	}

	if rec.Code != http.StatusBadRequest {
		t.Fatalf("expected status 400, got %d", rec.Code)
	}

	if !strings.Contains(rec.Body.String(), "item is not") {
		t.Fatalf("expected a type error, got %q", rec.Body.String())
	}
}

func TestUsableKey(t *testing.T) {
	for key, want := range map[string]bool{
		"": false,
		"0123456789abcdef": true,
		"a-perfectly-fine-key": true,
		"change-me": false,
		"change-me-to-a-long-random-key": false,
		"password": false,
		"replace-me-with-a-long-random-key": false,
		"too-short": false,
	} {
		if got := usableKey(key); got != want {
			t.Errorf("usableKey(%q) = %v, want %v", key, got, want)
		}
	}
}

// createdSrc decodes the 5 byte response a create*Source route returns
func createdSrc(t *testing.T, body io.Reader) PackageSource {
	t.Helper()

	buf := &bytes.Buffer{}

	buf.ReadFrom(body)

	if buf.Len() != 5 {
		t.Fatalf("expected a 5 byte source id, got %d bytes", buf.Len())
	}

	return {
		Id: binary.BigEndian.Uint32(buf.Bytes()[1:5]),
	}
}

func newPostRequest(srv *httptest.Server, route string, body *bytes.Buffer, key string) (*http.Request, error) {
	req, err := http.NewRequest(http.MethodPost, srv.URL+"/"+route, body)
	if err != nil {
		return nil, err
	}

	req.Header.Set("Content-Type", "application/octet-stream")

	if key != "" {
		req.Header.Set("Authorization", bearerPrefix+key)
	}

	return req, nil
}

func post(t *testing.T, srv *httptest.Server, route string, body *bytes.Buffer) *http.Response {
	t.Helper()

	req, err := newPostRequest(srv, route, body, testEconomyKey)
	if err != nil {
		t.Fatalf("POST %s: %v", route, err)
	}

	res, err := srv.Client().Do(req)
	if err != nil {
		t.Fatalf("POST %s: %v", route, err)
	}

	return res
}

func putUint32(w *bytes.Buffer, v uint32) {
	b := make([]byte, 4)

	binary.BigEndian.PutUint32(b, v)
	w.Write(b)
}

func putUint64(w *bytes.Buffer, v uint64) {
	b := make([]byte, 8)

	binary.BigEndian.PutUint64(b, v)
	w.Write(b)
}

func registerRoutesMux(l *Ledger, e *Economy) *http.ServeMux {
	mux := http.NewServeMux()

	registerRoutes(mux, {e})

	return mux
}

func testServer(t *testing.T) (*httptest.Server, *Economy) {
	t.Helper()

	l, err := NewLedger(filepath.Join(t.TempDir(), "ledger.db"))
	if err != nil {
		t.Fatalf("create ledger: %v", err)
	}

	t.Cleanup(func() {
		l.Close()
	})

	e := NewEconomy(l, 10, 10, 100, 10, 10, 10, time.Hour*12)

	return httptest.NewServer(requireEconomyKey(testEconomyKey, loggingHandler(registerRoutesMux(l, e)))), e
}

func TestCatalogSalesExcludeCreatorCopies(t *testing.T) {
	srv, e := testServer(t)
	defer srv.Close()

	creator := User{Id: "creator"}
	item, _, err := e.CreateUnlimitedSourceFree(creator)
	if err != nil {
		t.Fatal(err)
	}
	component, _, err := e.CreateUnlimitedSourceFree(creator)
	if err != nil {
		t.Fatal(err)
	}
	pkg, _, err := e.CreatePackageSourceFree(creator, {component})
	if err != nil {
		t.Fatal(err)
	}
	check := func(asset CanOwnOne, want int) {
		t.Helper()
		body := &bytes.Buffer{}
		SerialiseItem(asset, body)
		res := post(t, srv, "countSales", body)
		defer res.Body.Close()
		data, err := io.ReadAll(res.Body)
		if err != nil || res.StatusCode != http.StatusOK || string(data) != strconv.Itoa(want) {
			t.Fatalf("sales for %v: HTTP %d, %s, %v, want %d", asset, res.StatusCode, data, err, want)
		}
		if got := e.CountOwnersOne(asset); got != want+1 || !e.OwnsOne(creator, asset) {
			t.Fatalf("expected creator and %d buyers for %v, got %d owners", want, asset, got)
		}
	}

	for _, asset := range []CanOwnOne{item.Create(), pkg.Create(), component.Create()} {
		check(asset, 0)
	}
	for i, src := range []Source{item, pkg} {
		key := strconv.Itoa(i)
		for range 2 {
			if _, err := e.Purchase(User{Id: "buyer"}, src, 0, 1, key); err != nil {
				t.Fatal(err)
			}
		}
	}
	for _, asset := range []CanOwnOne{item.Create(), pkg.Create(), component.Create()} {
		check(asset, 1)
	}
}

func TestCheckedSaleRequest(t *testing.T) {
	srv, e := testServer(t)
	defer srv.Close()

	src, err := e.CreateStaffLimited(User{Id: "creator"}, 1, LimitedSale{})
	if err != nil {
		t.Fatal(err)
	}

	edit := func(expected uint32, key string, want int) {
		t.Helper()
		body := &bytes.Buffer{}
		SerialiseItem(src, body)
		putUint64(body, 2)
		putUint32(body, 1)
		putUint64(body, 0)
		putUint64(body, 1)
		putUint32(body, expected)
		body.WriteString(key)
		res := post(t, srv, "editLimitedChecked", body)
		defer res.Body.Close()

		if res.StatusCode != want {
			t.Fatalf("expected %d, got %d", want, res.StatusCode)
		}
	}

	const key = "00000000-0000-4000-8000-000000000001"
	edit(0, "", http.StatusBadRequest)
	edit(1, key, http.StatusBadRequest)
	edit(0, key, http.StatusNoContent)
	edit(0, key, http.StatusNoContent)
	edit(1, key, http.StatusBadRequest)
	rows, err := e.LimitedListings()
	if err != nil || len(rows) != 1 || !rows[0].Available || rows[0].Remaining != 3 || rows[0].LastEdit != "" {
		t.Fatalf("retried edit: %v %v", rows, err)
	}
}

// Every route the TS client can call has to actually be registered, or it 404s at runtime.
// buyUnlimitedAsset and buyLimitedAsset shipped unregistered with fully written handlers.
func TestAllRoutesRegistered(t *testing.T) {
	srv, _ := testServer(t)

	defer srv.Close()

	// keep in step with the Route union in client/api.ts
	expected := []string{
		"ownsOne",
		"ownsMany",
		"ownersOne",
		"ownersMany",
		"countOwnersOne",
		"countSales",
		"countOwnersMany",
		"inventory",
		"inventoryCopies",
		"placeInventory",
		"assetCreators",
		"placeOwners",
		"balance",
		"prices",
		"stipend",
		"createStaffLimited",
		"editLimitedChecked",
		"resellers",
		"trades",
		"closeTrades",
		"tradeInventory",
		"tradeValues",
		"changeTrade",
		"listCopy",
		"cancelResale",
		"buyResale",
		"limitedListings",
		"createLimitedSource",
		"createUnlimitedSource",
		"createUnlimitedSourceFree",
		"createModelSource",
		"createPlace",
		"createPlaceAt",
		"createStarterPlace",
		"createPlaceAtUnlimited",
		"createGroup",
		"createGroupAt",
		"createUnlimitedSourceAt",
		"purchase",
		"buyUnlimitedAsset",
		"buyLimitedAsset",
		"createPackageSource",
		"createPackageSourceFree",
		"buyPackage",
		"packageContents",
		"limitedSources",
		"packageItems",
		"history",
		"historyOwner",
		"wardrobe",
	}

	for _, route := range expected {
		// an empty body decodes to nothing, which is enough to tell 404 apart from a handler running
		res := post(t, srv, route, bytes.NewBuffer(nil))

		res.Body.Close()

		if res.StatusCode == http.StatusNotFound {
			t.Errorf("route %s is not registered", route)
		}
	}

	if len(routes) != len(expected) {
		t.Errorf("server has %d routes, client expects %d", len(routes), len(expected))
	}
}

func TestBalanceIncludesNextStipendTime(t *testing.T) {
	srv, e := testServer(t)

	defer srv.Close()

	e.StipendTime = 36 * time.Hour
	u := User{
		Id: "stipend-balance-user",
	}
	readBalance := func() (string, int64) {
		body := &bytes.Buffer{}

		SerialiseItem(u, body)

		res := post(t, srv, "balance", body)

		defer res.Body.Close()

		if res.StatusCode != http.StatusOK {
			t.Fatalf("unexpected balance status %d", res.StatusCode)
		}

		balance, err := io.ReadAll(res.Body)
		if err != nil {
			t.Fatal(err)
		}

		next, err := strconv.ParseInt(res.Header.Get("X-Next-Stipend-At"), 10, 64)
		if err != nil {
			t.Fatal(err)
		}

		return string(balance), next
	}

	if balance, next := readBalance(); balance != "0" || next != 0 {
		t.Fatalf("expected zero balance and an immediately available stipend; got %s, %d", balance, next)
	}

	before := time.Now().Add(e.StipendTime).UnixMilli()

	if _, err := e.Stipend(u); err != nil {
		t.Fatal(err)
	}

	after := time.Now().Add(e.StipendTime).UnixMilli()
	if balance, next := readBalance(); balance != "10" || next < before || next > after {
		t.Fatalf("expected a balance of 10 and a 36-hour cooldown; got %s, %d", balance, next)
	}
}

// a zero price means no currency entry, not a zero-quantity one, which the transfer validator rejects
func TestBuyFreeAssetOverHTTP(t *testing.T) {
	srv, e := testServer(t)

	defer srv.Close()

	buyer := User{
		Id: "buyer",
	}
	creator := User{
		Id: "creator",
	}

	if _, err := e.MintCurrency(creator, 200); err != nil {
		t.Fatalf("MintCurrency creator: %v", err)
	}

	src, _, err := e.CreateUnlimitedSource(creator)
	if err != nil {
		t.Fatalf("CreateUnlimitedSource: %v", err)
	}

	before := e.Balance(creator)
	body := &bytes.Buffer{}

	SerialiseItem(buyer, body)
	SerialiseItem(src, body)
	putUint64(body, 0)

	res := post(t, srv, "buyUnlimitedAsset", body)

	defer res.Body.Close()

	if res.StatusCode != http.StatusNoContent {
		buf := &bytes.Buffer{}

		buf.ReadFrom(res.Body)
		t.Fatalf("expected 204, got %d: %s", res.StatusCode, buf.String())
	}

	if !e.OwnsOne(buyer, src.Create()) {
		t.Fatalf("expected buyer to own %v", src.Create())
	}

	if got := e.Balance(buyer); got != 0 {
		t.Fatalf("expected the buyer to pay nothing, got balance %d", got)
	}

	if got := e.Balance(creator); got != before {
		t.Fatalf("expected the creator to receive nothing, balance went %d -> %d", before, got)
	}
}

// the same for a limited purchase, which exercises the stocking path end to end
func TestBuyLimitedAssetOverHTTP(t *testing.T) {
	srv, e := testServer(t)

	defer srv.Close()

	buyer := User{
		Id: "buyer",
	}
	creator := User{
		Id: "creator",
	}

	if _, err := e.MintCurrency(creator, 400); err != nil {
		t.Fatalf("MintCurrency creator: %v", err)
	}

	if _, err := e.MintCurrency(buyer, 200); err != nil {
		t.Fatalf("MintCurrency buyer: %v", err)
	}

	src, _, err := e.CreateLimitedSource(creator, 5)
	if err != nil {
		t.Fatalf("CreateLimitedSource: %v", err)
	}

	list := post(t, srv, "limitedSources", bytes.NewBuffer(nil))

	defer list.Body.Close()

	items, err := DeserialiseItems(list.Body)
	if err != nil || !items.One.Has(src) || len(items.One) != 1 {
		t.Fatalf("limitedSources: %v, %v", items, err)
	}

	for _, attempt := range []struct {
		qty uint64
		status int
	}{
		{
			qty: 3,
			status: http.StatusBadRequest,
		},
		{
			qty: 1,
			status: http.StatusNoContent,
		},
		{
			qty: 1,
			status: http.StatusBadRequest,
		},
	} {
		body := &bytes.Buffer{}

		SerialiseItem(buyer, body)
		SerialiseItem(src, body)
		putUint64(body, 10)
		putUint64(body, attempt.qty)

		res := post(t, srv, "buyLimitedAsset", body)

		res.Body.Close()

		if res.StatusCode != attempt.status {
			t.Fatalf("quantity %d: expected %d, got %d", attempt.qty, attempt.status, res.StatusCode)
		}
	}

	if got := e.OwnsMany(buyer, src.Create()); got != 1 {
		t.Fatalf("expected buyer to own 1 %v, got %d", src.Create(), got)
	}

	if got := e.Balance(buyer); got != 190 {
		t.Fatalf("expected buyer balance 190, got %d", got)
	}
}

// an end-to-end unlimited purchase over HTTP, which is what the catalog buy action does
func TestBuyUnlimitedAssetOverHTTP(t *testing.T) {
	srv, e := testServer(t)

	defer srv.Close()

	buyer := User{
		Id: "buyer",
	}
	creator := User{
		Id: "creator",
	}

	if _, err := e.MintCurrency(creator, 200); err != nil {
		t.Fatalf("MintCurrency creator: %v", err)
	}

	if _, err := e.MintCurrency(buyer, 200); err != nil {
		t.Fatalf("MintCurrency buyer: %v", err)
	}

	src, _, err := e.CreateUnlimitedSource(creator)
	if err != nil {
		t.Fatalf("CreateUnlimitedSource: %v", err)
	}

	body := &bytes.Buffer{}

	SerialiseItem(buyer, body)
	SerialiseItem(src, body)
	putUint64(body, 25)

	res := post(t, srv, "buyUnlimitedAsset", body)

	defer res.Body.Close()

	if res.StatusCode != http.StatusNoContent {
		t.Fatalf("expected 204, got %d", res.StatusCode)
	}

	if !e.OwnsOne(buyer, src.Create()) {
		t.Fatalf("expected buyer to own %v", src.Create())
	}

	if got := e.Balance(buyer); got != 200-25 {
		t.Fatalf("expected buyer balance %d, got %d", 200-25, got)
	}

	// creator paid the 10 UnlimitedSourcePrice up front, then earned the 25 sale price
	if got := e.Balance(creator); got != 200-10+25 {
		t.Fatalf("expected creator balance %d, got %d", 200-10+25, got)
	}
}

// Concurrent HTTP purchases must be serialised, or they can all validate against the same stock and oversell.
func TestConcurrentBuyLimitedAssetOverHTTP(t *testing.T) {
	const (
		stock = 5
		buyers = 20
	)

	srv, e := testServer(t)

	defer srv.Close()

	creator := User{
		Id: "creator",
	}

	if _, err := e.MintCurrency(creator, 400); err != nil {
		t.Fatalf("MintCurrency creator: %v", err)
	}

	src, _, err := e.CreateLimitedSource(creator, stock)
	if err != nil {
		t.Fatalf("CreateLimitedSource: %v", err)
	}

	bodies := make([]*bytes.Buffer, buyers)

	for i := range bodies {
		buyer := User{
			Id: fmt.Sprintf("buyer%d", i),
		}

		if _, err := e.MintCurrency(buyer, 10); err != nil {
			t.Fatalf("MintCurrency %v: %v", buyer, err)
		}

		body := &bytes.Buffer{}

		SerialiseItem(buyer, body)
		SerialiseItem(src, body)
		putUint64(body, 10)
		putUint64(body, 1)

		bodies[i] = body
	}

	start := make(chan struct{})
	statuses := make(chan int, buyers)

	var wg sync.WaitGroup

	for _, body := range bodies {
		wg.Add(1)

		go func(body *bytes.Buffer) {
			defer wg.Done()

			<-start

			req, err := newPostRequest(srv, "buyLimitedAsset", body, testEconomyKey)
			if err != nil {
				statuses <- 0

				return
			}

			res, err := srv.Client().Do(req)
			if err != nil {
				statuses <- 0

				return
			}

			res.Body.Close()

			statuses <- res.StatusCode
		}(body)
	}

	close(start)
	wg.Wait()
	close(statuses)

	var ok, rejected int

	for status := range statuses {
		switch status {
		case http.StatusNoContent:
			ok++
		case http.StatusBadRequest:
			rejected++
		default:
			t.Fatalf("unexpected status %d", status)
		}
	}

	if ok != stock || rejected != buyers-stock {
		t.Fatalf("expected %d purchases and %d rejections, got %d and %d", stock, buyers-stock, ok, rejected)
	}

	var sold Quantity

	for _, qty := range e.OwnersMany(src.Create()) {
		sold += qty
	}

	if sold != stock {
		t.Fatalf("expected %d limited assets sold, got %d", stock, sold)
	}
}

func TestCreateGroupAndSourceAt(t *testing.T) {
	srv, e := testServer(t)

	defer srv.Close()

	creator, other := User{
		Id: "creator",
	}, User{
		Id: "other",
	}

	for _, u := range []User{creator, other} {
		if _, err := e.MintCurrency(u, 1_000); err != nil {
			t.Fatal(err)
		}
	}

	check := func(route string, u User, item Item, want int) {
		t.Helper()

		body := &bytes.Buffer{}

		SerialiseItem(u, body)
		SerialiseItem(item, body)

		res := post(t, srv, route, body)

		res.Body.Close()

		if res.StatusCode != want {
			t.Fatalf("%s %v: got status %d, want %d", route, item, res.StatusCode, want)
		}
	}
	group, src := RandGroup(), UnlimitedSource{
		Id: 123_456_789,
	}

	check("createGroupAt", creator, Group{}, http.StatusBadRequest)
	check("createUnlimitedSourceAt", creator, UnlimitedSource{
		Id: 1,
	}, http.StatusBadRequest)
	// the second request is a retry of a lost response, and the other user's is a collision
	for route, item := range map[string]Item{"createGroupAt": group, "createUnlimitedSourceAt": src} {
		check(route, creator, item, http.StatusNoContent)
		check(route, creator, item, http.StatusNoContent)
		check(route, other, item, http.StatusBadRequest)
	}

	if got, want := e.Balance(creator), 1_000-e.GroupPrice-e.UnlimitedSourcePrice; got != want {
		t.Fatalf("expected each creation to be charged once, leaving %d, got %d", want, got)
	}

	if got := e.Balance(other); got != 1_000 {
		t.Fatalf("expected collisions to cost nothing, got a balance of %d", got)
	}
}

// a staff bundle over HTTP costs nothing: the free package source takes ownership of its components without charging
func TestCreatePackageSourceFreeOverHTTP(t *testing.T) {
	srv, e := testServer(t)

	defer srv.Close()

	staff := User{
		Id: "staff",
	}

	var comps []UnlimitedSource

	for range 2 {
		c, _, err := e.CreateUnlimitedSourceFree(staff)
		if err != nil {
			t.Fatalf("CreateUnlimitedSourceFree: %v", err)
		}

		comps = append(comps, c)
	}

	body := &bytes.Buffer{}

	SerialiseItem(staff, body)
	putUint32(body, uint32(len(comps)))

	for _, c := range comps {
		SerialiseItem(c, body)
	}

	res := post(t, srv, "createPackageSourceFree", body)

	defer res.Body.Close()

	if res.StatusCode != http.StatusOK {
		t.Fatalf("expected 200 from createPackageSourceFree, got %d", res.StatusCode)
	}

	pkgSrc := createdSrc(t, res.Body)
	if !e.OwnsOne(staff, pkgSrc) {
		t.Fatalf("expected staff to own %v", pkgSrc)
	}

	for _, c := range comps {
		if !e.OwnsOne(pkgSrc, c) {
			t.Fatalf("expected %v to hold %v", pkgSrc, c)
		}
	}

	if got := e.Balance(staff); got != 0 {
		t.Fatalf("expected a free package to cost nothing, got balance %d", got)
	}
}

// a limited source can't be a package component, and the HTTP response has to say so
func TestCreatePackageSourceRejectsLimitedOverHTTP(t *testing.T) {
	srv, e := testServer(t)

	defer srv.Close()

	creator := User{
		Id: "creator",
	}

	if _, err := e.MintCurrency(creator, 200); err != nil {
		t.Fatalf("MintCurrency: %v", err)
	}

	limited, _, err := e.CreateLimitedSource(creator, 5)
	if err != nil {
		t.Fatalf("CreateLimitedSource: %v", err)
	}

	body := &bytes.Buffer{}

	SerialiseItem(creator, body)
	putUint32(body, 1)
	SerialiseItem(limited, body)

	res := post(t, srv, "createPackageSource", body)

	defer res.Body.Close()

	if res.StatusCode != http.StatusBadRequest {
		t.Fatalf("expected 400 for a limited component, got %d", res.StatusCode)
	}

	buf := &bytes.Buffer{}

	buf.ReadFrom(res.Body)

	if !bytes.Contains(buf.Bytes(), []byte("limited")) {
		t.Fatalf("expected the response to name the problem, got %q", buf.String())
	}
}

func TestStarterPlace(t *testing.T) {
	srv, e := testServer(t)
	defer srv.Close()

	user := User{Id: "newcomer"}
	first := NewPlace(123_456_789)
	second := NewPlace(123_456_790)
	check := func(route string, place Place, want int) {
		t.Helper()
		body := &bytes.Buffer{}
		SerialiseItem(user, body)
		SerialiseItem(place, body)
		res := post(t, srv, route, body)
		res.Body.Close()
		if res.StatusCode != want {
			t.Fatalf("%s got %d, want %d", route, res.StatusCode, want)
		}
	}

	check("createStarterPlace", first, http.StatusNoContent)
	check("createStarterPlace", first, http.StatusNoContent)
	check("createStarterPlace", second, http.StatusConflict)
	check("createPlaceAt", second, http.StatusPaymentRequired)
	if !e.OwnsOne(user, first) || e.OwnsOne(user, second) || e.Balance(user) != 0 {
		t.Fatal("expected only the starter place and no currency change")
	}
}

func TestCreatePlaceAt(t *testing.T) {
	srv, e := testServer(t)

	defer srv.Close()

	creator := User{
		Id: "creator",
	}
	other := User{
		Id: "other",
	}
	p := NewPlace(123_456_789)

	for _, u := range []User{creator, other} {
		if _, err := e.MintCurrency(u, 2*e.PlacePrice); err != nil {
			t.Fatal(err)
		}
	}

	check := func(u User, place Place, want int) {
		t.Helper()

		body := &bytes.Buffer{}

		SerialiseItem(u, body)
		SerialiseItem(place, body)

		res := post(t, srv, "createPlaceAt", body)

		res.Body.Close()

		if res.StatusCode != want {
			t.Fatalf("got status %d, want %d", res.StatusCode, want)
		}
	}

	check(creator, NewPlace(1), http.StatusBadRequest)
	check(creator, p, http.StatusNoContent)
	check(creator, p, http.StatusNoContent)
	check(other, p, http.StatusBadRequest)

	if !e.OwnsOne(creator, p) || e.Balance(creator) != e.PlacePrice || e.Balance(other) != 2*e.PlacePrice {
		t.Fatal("expected one purchase and no charge for the retry or collision")
	}
}

// a staff creation over HTTP costs nothing: the free unlimited source is handed over even with no currency
func TestCreateUnlimitedSourceFreeOverHTTP(t *testing.T) {
	srv, e := testServer(t)

	defer srv.Close()

	body := &bytes.Buffer{}
	staff := User{
		Id: "staff",
	}

	SerialiseItem(staff, body)

	res := post(t, srv, "createUnlimitedSourceFree", body)

	defer res.Body.Close()

	if res.StatusCode != http.StatusOK {
		t.Fatalf("expected 200 from createUnlimitedSourceFree, got %d", res.StatusCode)
	}

	buf := &bytes.Buffer{}

	buf.ReadFrom(res.Body)

	srcBytes := buf.Bytes()
	if len(srcBytes) != 5 {
		t.Fatalf("expected a 5 byte source id, got %d bytes", len(srcBytes))
	}

	src := UnlimitedSource{
		Id: binary.BigEndian.Uint32(srcBytes[1:]),
	}
	if !e.OwnsOne(staff, src) {
		t.Fatalf("expected staff to own %v", src)
	}

	if got := e.Balance(staff); got != 0 {
		t.Fatalf("expected a free source to cost nothing, got balance %d", got)
	}
}

func TestEconomyKeyRequired(t *testing.T) {
	srv, _ := testServer(t)

	defer srv.Close()

	for name, authorization := range map[string]string{
		"empty-bear": bearerPrefix,
		"malformed": "Basic dGVzdA==",
		"missing": "",
		"wrong": "Bearer wrong-key",
	} {
		t.Run(name, func(t *testing.T) {
			req, err := newPostRequest(srv, "prices", bytes.NewBuffer(nil), "")
			if err != nil {
				t.Fatalf("build request: %v", err)
			}

			if authorization != "" {
				req.Header.Set("Authorization", authorization)
			}

			res, err := srv.Client().Do(req)
			if err != nil {
				t.Fatalf("POST prices: %v", err)
			}

			defer res.Body.Close()

			if res.StatusCode != http.StatusUnauthorized {
				t.Fatalf("expected 401, got %d", res.StatusCode)
			}
		})
	}
}

// the free routes carry no permission check of their own, so a missing or wrong key must still be refused
func TestFreeRoutesRequireKey(t *testing.T) {
	srv, _ := testServer(t)

	defer srv.Close()

	for _, route := range []string{"createUnlimitedSourceFree", "createPackageSourceFree"} {
		for name, authorization := range map[string]string{
			"empty-bear": bearerPrefix,
			"malformed": "Basic dGVzdA==",
			"missing": "",
			"wrong": "Bearer wrong-key",
		} {
			t.Run(route+"/"+name, func(t *testing.T) {
				req, err := newPostRequest(srv, route, bytes.NewBuffer(nil), "")
				if err != nil {
					t.Fatalf("build request: %v", err)
				}

				if authorization != "" {
					req.Header.Set("Authorization", authorization)
				}

				res, err := srv.Client().Do(req)
				if err != nil {
					t.Fatalf("POST %s: %v", route, err)
				}

				defer res.Body.Close()

				if res.StatusCode != http.StatusUnauthorized {
					t.Fatalf("expected 401, got %d", res.StatusCode)
				}
			})
		}
	}
}

func TestHistoryLimit(t *testing.T) {
	srv, _ := testServer(t)

	defer srv.Close()

	body := &bytes.Buffer{}

	putUint32(body, uint32(maxHistoryEntries)+1)

	res := post(t, srv, "history", body)

	defer res.Body.Close()

	if res.StatusCode != http.StatusBadRequest {
		t.Fatalf("expected 400 for too much history, got %d", res.StatusCode)
	}
}

func TestOversizedRequestBodyRejected(t *testing.T) {
	srv, _ := testServer(t)

	defer srv.Close()

	body := bytes.NewBuffer(make([]byte, maxRequestBodyBytes+1))
	res := post(t, srv, "prices", body)

	defer res.Body.Close()

	if res.StatusCode != http.StatusRequestEntityTooLarge {
		t.Fatalf("expected 413 for an oversized body, got %d", res.StatusCode)
	}
}

func TestPackageComponentCountLimit(t *testing.T) {
	srv, _ := testServer(t)

	defer srv.Close()

	body := &bytes.Buffer{}

	SerialiseItem(User{
		Id: "someone",
	}, body)
	putUint32(body, uint32(MaxCollectionEntries)+1)

	res := post(t, srv, "createPackageSource", body)

	defer res.Body.Close()

	if res.StatusCode != http.StatusBadRequest {
		t.Fatalf("expected 400 for too many components, got %d", res.StatusCode)
	}
}

// packageContents and packageItems over HTTP, so the Site can read bundle contents from the ledger
func TestPackageContentsOverHTTP(t *testing.T) {
	srv, e := testServer(t)

	defer srv.Close()

	creator := User{
		Id: "creator",
	}

	if _, err := e.MintCurrency(creator, 200); err != nil {
		t.Fatalf("MintCurrency: %v", err)
	}

	comps := make([]UnlimitedSource, 2)
	sources := make([]PackageComponent, 2)

	for i := range comps {
		c, _, err := e.CreateUnlimitedSource(creator)
		if err != nil {
			t.Fatalf("CreateUnlimitedSource: %v", err)
		}

		comps[i] = c
		sources[i] = c
	}

	body := &bytes.Buffer{}

	SerialiseItem(creator, body)
	putUint32(body, uint32(len(sources)))

	for _, c := range comps {
		SerialiseItem(c, body)
	}

	res := post(t, srv, "createPackageSource", body)
	if res.StatusCode != http.StatusOK {
		t.Fatalf("createPackageSource: %d", res.StatusCode)
	}

	pkgSrc := createdSrc(t, res.Body)

	res.Body.Close()

	body = &bytes.Buffer{}

	SerialiseItem(pkgSrc, body)

	res = post(t, srv, "packageContents", body)

	if res.StatusCode != http.StatusOK {
		t.Fatalf("packageContents: %d", res.StatusCode)
	}

	buf := &bytes.Buffer{}

	buf.ReadFrom(res.Body)

	contents, err := DeserialiseItems(bytes.NewReader(buf.Bytes()))
	if err != nil {
		t.Fatalf("deserialise contents: %v", err)
	}

	if !contents.One.Has(pkgSrc.Create()) {
		t.Fatalf("expected contents to include the package")
	}

	for _, c := range comps {
		if !contents.One.Has(c.Create()) {
			t.Fatalf("expected contents to include %v", c.Create())
		}
	}

	// the global package item list, which the catalog uses to hide contents
	res = post(t, srv, "packageItems", bytes.NewBuffer(nil))

	if res.StatusCode != http.StatusOK {
		t.Fatalf("packageItems: %d", res.StatusCode)
	}

	buf = &bytes.Buffer{}

	buf.ReadFrom(res.Body)

	items, err := DeserialiseItems(bytes.NewReader(buf.Bytes()))
	if err != nil {
		t.Fatalf("deserialise package items: %v", err)
	}

	for _, c := range comps {
		if !items.One.Has(c.Create()) {
			t.Fatalf("expected %v in the package item list", c.Create())
		}
	}

	if items.One.Has(pkgSrc.Create()) {
		t.Fatalf("expected the package itself not to be in the package item list")
	}
}

// the whole package flow over HTTP: create a package source, then sell it
func TestPackageOverHTTP(t *testing.T) {
	srv, e := testServer(t)

	defer srv.Close()

	buyer := User{
		Id: "buyer",
	}
	creator := User{
		Id: "creator",
	}

	for _, u := range []User{creator, buyer} {
		if _, err := e.MintCurrency(u, 200); err != nil {
			t.Fatalf("MintCurrency %v: %v", u, err)
		}
	}

	// two component sources
	var comps []UnlimitedSource

	for range 2 {
		c, _, err := e.CreateUnlimitedSource(creator)
		if err != nil {
			t.Fatalf("CreateUnlimitedSource: %v", err)
		}

		comps = append(comps, c)
	}

	// create the package source over HTTP
	body := &bytes.Buffer{}

	SerialiseItem(creator, body)
	putUint32(body, uint32(len(comps)))

	for _, c := range comps {
		SerialiseItem(c, body)
	}

	res := post(t, srv, "createPackageSource", body)

	defer res.Body.Close()

	if res.StatusCode != http.StatusOK {
		t.Fatalf("expected 200 from createPackageSource, got %d", res.StatusCode)
	}

	buf := &bytes.Buffer{}

	buf.ReadFrom(res.Body)

	srcBytes := buf.Bytes()
	if len(srcBytes) != 5 {
		t.Fatalf("expected a 5 byte source id, got %d bytes", len(srcBytes))
	}

	if srcBytes[0] != byte(10) {
		t.Fatalf("expected type byte %d for PackageSource, got %d", 10, srcBytes[0])
	}

	pkgSrc := PackageSource{
		Id: binary.BigEndian.Uint32(srcBytes[1:]),
	}
	// buy it over HTTP
	body = &bytes.Buffer{}

	SerialiseItem(buyer, body)
	SerialiseItem(pkgSrc, body)
	putUint64(body, 35)

	res2 := post(t, srv, "buyPackage", body)

	defer res2.Body.Close()

	if res2.StatusCode != http.StatusNoContent {
		t.Fatalf("expected 204 from buyPackage, got %d", res2.StatusCode)
	}

	if !e.OwnsOne(buyer, pkgSrc.Create()) {
		t.Fatalf("expected buyer to own the package")
	}

	for _, c := range comps {
		if !e.OwnsOne(buyer, c.Create()) {
			t.Fatalf("expected buyer to own component %v", c.Create())
		}
	}

	if got := e.Balance(buyer); got != 200-35 {
		t.Fatalf("expected buyer balance %d, got %d", 200-35, got)
	}
}

func TestPlaceCreationFunds(t *testing.T) {
	for _, route := range []string{"createPlaceAt", "createPlaceAtUnlimited"} {
		t.Run(route, func(t *testing.T) {
			srv, e := testServer(t)

			defer srv.Close()

			user := User{
				Id: "creator",
			}
			place := NewPlace(123_456_789)
			check := func(want int) {
				t.Helper()

				body := &bytes.Buffer{}

				SerialiseItem(user, body)
				SerialiseItem(place, body)

				res := post(t, srv, route, body)

				res.Body.Close()

				if res.StatusCode != want {
					t.Fatalf("got status %d, want %d", res.StatusCode, want)
				}
			}

			check(http.StatusPaymentRequired)

			if e.OwnsOne(user, place) {
				t.Fatal("a refused purchase granted ownership")
			}

			if _, err := e.MintCurrency(user, e.PlacePrice); err != nil {
				t.Fatal(err)
			}

			check(http.StatusNoContent)
			check(http.StatusNoContent)

			if !e.OwnsOne(user, place) || e.Balance(user) != 0 {
				t.Fatal("expected exactly 1 charge, including the retry at zero balance")
			}
		})
	}
}

func TestPlaceCreationLimit(t *testing.T) {
	srv, e := testServer(t)

	defer srv.Close()

	user := User{
		Id: "creator",
	}

	if _, err := e.MintCurrency(user, (PlaceLimit+2)*e.PlacePrice); err != nil {
		t.Fatal(err)
	}

	for i := range PlaceLimit - 1 {
		if _, err := e.CreatePlaceAt(user, NewPlace(uint32(123_456_780+i))); err != nil {
			t.Fatal(err)
		}
	}

	bodyFor := func(id uint32) *bytes.Buffer {
		body := &bytes.Buffer{}

		SerialiseItem(user, body)
		SerialiseItem(NewPlace(id), body)

		return body
	}
	create := func(route string, id uint32) int {
		res := post(t, srv, route, bodyFor(id))

		res.Body.Close()

		return res.StatusCode
	}

	type result struct {
		id uint32
		status int
		err error
	}

	results := make(chan result, 2)

	for _, id := range []uint32{223_456_789, 223_456_790} {
		req, err := newPostRequest(srv, "createPlaceAt", bodyFor(id), testEconomyKey)
		if err != nil {
			t.Fatal(err)
		}

		go func() {
			res, err := srv.Client().Do(req)
			if err != nil {
				results <- {
					id: id,
					err: err,
				}

				return
			}

			res.Body.Close()

			results <- {
				id: id,
				status: res.StatusCode,
			}
		}()
	}

	first, second := <-results, <-results
	if first.err != nil || second.err != nil {
		t.Fatalf("concurrent creation failed: %v, %v", first.err, second.err)
	}

	if second.status == http.StatusNoContent {
		first, second = second, first
	}

	if first.status != http.StatusNoContent || second.status != http.StatusConflict {
		t.Fatalf("expected one creation and one conflict, got %d and %d", first.status, second.status)
	}

	if status := create("createPlaceAt", first.id); status != http.StatusNoContent {
		t.Fatalf("retry at the limit returned %d", status)
	}

	if status := create("createPlaceAt", second.id); status != http.StatusConflict {
		t.Fatalf("creation at the limit returned %d", status)
	}

	if _, _, err := e.CreatePlace(user); err == nil {
		t.Fatal("creation with a generated ID should also respect the limit")
	}

	if status := create("createPlaceAtUnlimited", second.id); status != http.StatusNoContent {
		t.Fatalf("administrator creation returned %d", status)
	}

	if e.Balance(user) != e.PlacePrice {
		t.Fatal("expected charges only for successful creations")
	}

	body := &bytes.Buffer{}

	SerialiseItem(user, body)

	res := post(t, srv, "placeInventory", body)

	defer res.Body.Close()

	if res.Header.Get("X-Place-Limit") != strconv.Itoa(PlaceLimit) {
		t.Fatal("place inventory should expose the enforced limit")
	}
	if res.Header.Get("X-Starter-Place") != "1" {
		t.Fatal("place inventory should advertise starter place support")
	}

	items, err := DeserialiseItems(res.Body)
	if err != nil || len(items.One) != PlaceLimit+1 || len(items.Many) != 0 {
		t.Fatalf("unexpected place inventory: %v, %v", items, err)
	}
}

func TestAssetCreators(t *testing.T) {
	srv, e := testServer(t)
	defer srv.Close()

	creator := User{Id: "creator"}
	part, _, err := e.CreateUnlimitedSourceFree(creator)
	if err != nil {
		t.Fatal(err)
	}
	pkg, _, err := e.CreatePackageSourceFree(creator, []PackageComponent{part})
	if err != nil {
		t.Fatal(err)
	}
	limited, err := e.CreateStaffLimited(User{Id: "artist"}, 3, LimitedSale{Enabled: true})
	if err != nil {
		t.Fatal(err)
	}
	if _, _, err := e.BuyLimitedAsset(creator, limited, 0, 1); err != nil {
		t.Fatal(err)
	}

	body, err := json.Marshal([]uint32{part.Id, pkg.Id, limited.Id, 0})
	if err != nil {
		t.Fatal(err)
	}
	res := post(t, srv, "assetCreators", bytes.NewBuffer(body))
	defer res.Body.Close()
	var creators map[uint32]string
	if err := json.NewDecoder(res.Body).Decode(&creators); err != nil {
		t.Fatal(err)
	}
	if len(creators) != 3 || creators[part.Id] != creator.Id || creators[pkg.Id] != creator.Id || creators[limited.Id] != "artist" {
		t.Fatalf("unexpected creators: %v", creators)
	}
}

func TestPlaceOwners(t *testing.T) {
	srv, e := testServer(t)

	defer srv.Close()

	for i, name := range []string{"alice", "bob"} {
		user := User{
			Id: name,
		}

		if _, err := e.MintCurrency(user, e.PlacePrice); err != nil {
			t.Fatal(err)
		}

		if _, err := e.CreatePlaceAt(user, NewPlace(uint32(123_456_780+i))); err != nil {
			t.Fatal(err)
		}
	}

	res := post(t, srv, "placeOwners", bytes.NewBufferString("[123456781,123456780,123456789]"))

	defer res.Body.Close()

	var owners map[uint32]string

	if err := json.NewDecoder(res.Body).Decode(&owners); err != nil {
		t.Fatal(err)
	}

	if len(owners) != 2 || owners[123_456_780] != "alice" || owners[123_456_781] != "bob" {
		t.Fatalf("unexpected owners: %v", owners)
	}
}

func TestPurchaseOverHTTP(t *testing.T) {
	const key = "0b0f1d5e-3c57-4b0e-9d0c-6f6f0a4f7a11"

	srv, e := testServer(t)

	defer srv.Close()

	buyer, creator := User{
		Id: "buyer",
	}, User{
		Id: "creator",
	}

	for _, u := range []User{buyer, creator} {
		if _, err := e.MintCurrency(u, 1_000); err != nil {
			t.Fatal(err)
		}
	}

	src, _, err := e.CreateLimitedSource(creator, 5)
	if err != nil {
		t.Fatal(err)
	}

	for _, c := range []struct {
		key string
		price uint64
		want int
	}{
		{
			key: "",
			price: 30,
			want: http.StatusBadRequest,
		},
		{
			key: strings.ToUpper(key),
			price: 30,
			want: http.StatusBadRequest,
		},
		{
			key: key + "0",
			price: 30,
			want: http.StatusBadRequest,
		},
		{
			key: key + "\n",
			price: 30,
			want: http.StatusBadRequest,
		},
		{
			key: key,
			price: 30,
			want: http.StatusNoContent,
		},
		{
			key: key,
			price: 30,
			want: http.StatusNoContent,
		},
		{
			key: key,
			price: 31,
			want: http.StatusConflict,
		},
	} {
		body := &bytes.Buffer{}

		SerialiseItem(buyer, body)
		SerialiseItem(src, body)
		binary.Write(body, binary.BigEndian, c.price)
		binary.Write(body, binary.BigEndian, uint64(1))
		body.WriteString(c.key)

		res := post(t, srv, "purchase", body)

		res.Body.Close()

		if res.StatusCode != c.want {
			t.Fatalf("key %q at %d: got status %d, want %d", c.key, c.price, res.StatusCode, c.want)
		}
	}

	if e.OwnsMany(buyer, src.Create()) != 1 || e.Balance(buyer) != 970 {
		t.Fatalf("expected one copy for 30, got %d and a balance of %d", e.OwnsMany(buyer, src.Create()), e.Balance(buyer))
	}
}

// the loop variable in registerRoutes must not leak between routes, or every route would end up dispatching to whichever handler ran last
func TestRegisterRoutesDispatchesIndependently(t *testing.T) {
	srv, _ := testServer(t)

	defer srv.Close()

	// balance takes a User and writes a decimal; ownsOne takes two items and writes a byte if both routed to the same handler these would disagree
	body := &bytes.Buffer{}

	SerialiseItem(User{
		Id: "someone",
	}, body)
	putUint64(body, 0) // a stray uint64 so a mis-dispatch shows up as a decode error

	res := post(t, srv, "balance", body)

	defer res.Body.Close()

	if res.StatusCode != http.StatusOK {
		t.Fatalf("expected 200 from balance, got %d", res.StatusCode)
	}

	buf := &bytes.Buffer{}

	buf.ReadFrom(res.Body)

	if buf.Len() == 0 {
		t.Fatalf("expected balance to write a value")
	}
}

func TestRetryModelPublication(t *testing.T) {
	srv, e := testServer(t)

	defer srv.Close()

	tid := NewTransferID(uint64(time.Now().UnixNano()), "efcbb24b-49c2-4762-bf89-fee68453f45c")
	request := func(u User, status int) []byte {
		body := &bytes.Buffer{}

		SerialiseItem(u, body)
		body.Write(tid.Serialise())

		res := post(t, srv, "createModelSource", body)

		defer res.Body.Close()

		if res.StatusCode != status {
			t.Fatalf("expected %d, got %d", status, res.StatusCode)
		}

		result, err := io.ReadAll(res.Body)
		if err != nil {
			t.Fatal(err)
		}

		return result
	}
	user := User{
		Id: "creator",
	}
	first := request(user, http.StatusOK)

	if retry := request(user, http.StatusOK); len(first) != 5 || !bytes.Equal(first, retry) || !e.OwnsOne(user, UnlimitedSource{
		Id: binary.BigEndian.Uint32(first[1:]),
	}) {
		t.Fatal("retry must return the same owned source")
	}

	request({
		Id: "other",
	}, http.StatusBadRequest)
}
