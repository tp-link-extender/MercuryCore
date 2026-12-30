package main

import (
	"bytes"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"path/filepath"
	"slices"
	"testing"
	"testing/synctest"
	"time"

	. "Economy/ledger"
)

func TestResaleRoutes(t *testing.T) {
	synctest.Test(t, func(t *testing.T) {
		const maximum = 999_999_999

		l, err := NewLedger(filepath.Join(t.TempDir(), "test.db"))
		if err != nil {
			t.Fatal(err)
		}

		defer l.Close()

		e := NewEconomy(l, 0, 0, 0, 0, 0, 0, time.Hour)
		seller, buyer := User{
			Id: "seller",
		}, User{
			Id: "buyer",
		}

		src, err := e.CreateStaffLimited({
			Id: "creator",
		}, 2, {
			Enabled: true,
		})
		if err != nil {
			t.Fatal(err)
		}

		if _, _, err := e.BuyLimitedAsset(seller, src, 0, 1); err != nil {
			t.Fatal(err)
		}

		if _, _, err := e.BuyLimitedAsset(buyer, src, 0, 1); err != nil {
			t.Fatal(err)
		}

		if _, err := e.MintCurrency(buyer, 15); err != nil {
			t.Fatal(err)
		}

		mux := requireEconomyKey(testEconomyKey, registerRoutesMux(l, e))
		call := func(route string, user User, price uint64, listing string, status int) *bytes.Buffer {
			t.Helper()

			body := &bytes.Buffer{}

			SerialiseItem(src, body)
			SerialiseItem(user, body)

			if route != "resellers" {
				putUint64(body, 1)
			}

			if route == "listCopy" || route == "buyResale" {
				putUint64(body, price)
			}

			body.WriteString(listing)

			req := httptest.NewRequest(http.MethodPost, "/"+route, body)

			req.Header.Set("Authorization", "Bearer "+testEconomyKey)

			w := httptest.NewRecorder()

			mux.ServeHTTP(w, req)

			if w.Code != status {
				t.Fatalf("%s: %d %s", route, w.Code, w.Body.String())
			}

			return w.Body
		}
		page := func() (p ResalePage) {
			t.Helper()

			if err := json.Unmarshal(call("resellers", buyer, 0, "", 200).Bytes(), &p); err != nil {
				t.Fatal(err)
			}

			return
		}

		call("listCopy", seller, 8, "", 400)
		time.Sleep(24 * time.Hour)
		call("listCopy", seller, 8, "", 204)

		first := page()
		if first.Sale.BestPrice == nil || *first.Sale.BestPrice != 8 || len(first.Offers) != 1 {
			t.Fatalf("%+v", first)
		}

		call("cancelResale", seller, 0, first.Offers[0].ID, 204)
		call("listCopy", seller, 6, "", 204)

		id := page().Offers[0].ID

		call("buyResale", buyer, 6, id, 204)
		call("buyResale", buyer, 6, id, 204)

		final := page()
		copies := []CopyRange{
			{
				First: 1,
				Last: 1,
			},
			{
				First: 2,
				Last: 2,
			},
		}

		if len(final.Offers) != 0 || !slices.Equal(final.Copies, copies) || e.Balance(buyer) != 9 || e.Balance(seller) != 6 {
			t.Fatalf("bad settlement: %+v", final)
		}

		call("listCopy", buyer, 0, "", 204)

		free := page()
		if free.Sale.BestPrice == nil || *free.Sale.BestPrice != 0 || len(free.Offers) != 1 {
			t.Fatalf("missing free listing: %+v", free)
		}

		recipient := User{
			Id: "recipient",
		}

		call("buyResale", recipient, 0, free.Offers[0].ID, 204)
		call("buyResale", recipient, 0, free.Offers[0].ID, 204)

		got, err := e.Resellers(src, recipient)
		if err != nil || got.Sale.BestPrice != nil || !slices.Equal(got.Copies, copies[:1]) || e.Balance(recipient) != 0 || e.Balance(buyer) != 9 {
			t.Fatalf("free transfer: %+v, %v", got, err)
		}

		call("listCopy", recipient, maximum+1, "", 400)
		call("listCopy", recipient, maximum, "", 204)

		expensive := page().Offers[0]

		call("buyResale", buyer, maximum, expensive.ID, 400)

		if unchanged := page(); !slices.Equal(unchanged.Offers, []Offer{expensive}) || e.Balance(recipient) != 0 || e.Balance(buyer) != 9 || !slices.Equal(unchanged.Copies, copies[1:]) {
			t.Fatal("failed checkout changed the listing, balances, or serial ownership")
		}

		if _, err := e.MintCurrency(buyer, maximum); err != nil {
			t.Fatal(err)
		}

		call("buyResale", buyer, maximum, expensive.ID, 204)

		if e.Balance(recipient) != maximum || e.Balance(buyer) != 9 || !slices.Equal(page().Copies, copies) {
			t.Fatal("maximum-price transfer did not settle exactly")
		}
	})
}
