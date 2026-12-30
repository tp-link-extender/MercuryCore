package main

import (
	"bytes"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"path/filepath"
	"testing"
	"testing/synctest"
	"time"

	. "Economy/ledger"
)

func TestTradeRoutes(t *testing.T) {
	synctest.Test(t, func(t *testing.T) {
		// Seed two legacy batches to exercise both sides of a trade larger than 4 KiB.
		const count = 100

		check := func(err error) {
			t.Helper()

			if err != nil {
				t.Fatal(err)
			}
		}
		l, err := NewLedger(filepath.Join(t.TempDir(), "trades.db"))

		check(err)

		defer l.Close()

		e := NewEconomy(l, 0, 0, 0, 0, 0, 0, time.Hour)
		a, b, c := User{
			Id: "alice",
		}, User{
			Id: "bob",
		}, User{
			Id: "cara",
		}
		mint := func(owner User) LimitedSource {
			src, err := e.CreateStaffLimited(c, 1, {
				Enabled: true,
			})

			check(err)

			_, _, err = e.BuyLimitedAsset(owner, src, 0, 1)

			check(err)

			return src
		}
		first, second, third := mint(a), mint(a), mint(b)
		batch, err := e.CreateStaffLimited(c, 2*count, {
			Enabled: true,
		})

		check(err)

		for _, owner := range []User{a, b} {
			time.Sleep(time.Millisecond)
			check(l.Transfer(MakeTransferID(), {
				{
					Owner: batch,
					Items: {
						Many: {
							batch.Create(): count,
						},
					},
				},
				{
					Owner: owner,
				},
			}))
		}

		_, err = e.MintCurrency(b, 10)

		check(err)
		time.Sleep(24 * time.Hour)

		mux := requireEconomyKey(testEconomyKey, registerRoutesMux(l, e))
		call := func(route string, actor User, payload any, status int, result any) string {
			t.Helper()

			var body bytes.Buffer

			SerialiseItem(actor, &body)

			if owner, ok := payload.(User); ok {
				SerialiseItem(owner, &body)
			} else if route == "closeTrades" {
				body.Write(make([]byte, 8))
			} else if payload != nil {
				check(json.NewEncoder(&body).Encode(payload))
			}

			req := httptest.NewRequest(http.MethodPost, "/"+route, &body)

			req.Header.Set("Authorization", "Bearer "+testEconomyKey)

			w := httptest.NewRecorder()

			mux.ServeHTTP(w, req)

			if w.Code != status {
				t.Fatalf("%s: %d %s", route, w.Code, w.Body.String())
			}

			if result != nil {
				check(json.Unmarshal(w.Body.Bytes(), result))
			}

			return w.Header().Get("Trade-ID")
		}

		var stock []TradeStock

		call("tradeInventory", a, a, 200, &stock)

		if len(stock) != 3 {
			t.Fatal(stock)
		}

		offer := TradeRequest{
			Action: "offer",
			Other: b.Id,
			Give: {
				Copies: {
					{
						Asset: first.Id,
						Serial: 1,
					},
					{
						Asset: second.Id,
						Serial: 1,
					},
				},
			},
			Receive: {
				Copies: {
					{
						Asset: third.Id,
						Serial: 1,
					},
				},
				Currency: 9,
			},
		}

		for i := range count {
			offer.Give.Copies = append(offer.Give.Copies, TradeCopy{
				Asset: batch.Id,
				Serial: Quantity(i + 1),
			})
			offer.Receive.Copies = append(offer.Receive.Copies, TradeCopy{
				Asset: batch.Id,
				Serial: Quantity(count + i + 1),
			})
		}

		id := call("changeTrade", a, offer, 204, nil)

		if call("changeTrade", a, offer, 409, nil) != "" {
			t.Fatal("rejected offer returned a trade ID")
		}

		call("tradeInventory", a, b, 200, &stock)

		if len(stock) != 0 {
			t.Fatal("reserved copies still selectable")
		}

		call("tradeInventory", a, a, 200, &stock)

		if len(stock) != 3 {
			t.Fatal("owner's inventory should still show reserved Limiteds")
		}

		for _, row := range stock {
			if len(row.Owned) == 0 || len(row.Copies) != 0 {
				t.Fatalf("reserved copies should be visible but unavailable: %+v", row)
			}
		}

		var copies map[uint32][]CopyRange

		call("inventoryCopies", b, []uint32{first.Id, third.Id, batch.Id}, 200, &copies)

		if len(copies) != 2 || len(copies[batch.Id]) != 1 || copies[batch.Id][0] != (CopyRange{
			First: count + 1,
			Last: 2 * count,
		}) {
			t.Fatalf("inventory should include the user's reserved serials: %+v", copies)
		}

		var page struct {
			Trades []Trade
		}
		call("trades", c, nil, 200, &page)

		if len(page.Trades) != 0 {
			t.Fatal("unrelated user saw trade")
		}

		call("trades", b, nil, 200, &page)

		if len(page.Trades) != 1 || page.Trades[0].ID != id {
			t.Fatal(page)
		}

		reply := TradeRequest{
			Action: "accept",
			ID: page.Trades[0].ID,
			Give: offer.Receive,
		}

		call("changeTrade", c, reply, 400, nil)

		if call("changeTrade", b, reply, 204, nil) != id {
			t.Fatal("acceptance returned the wrong trade ID")
		}

		call("closeTrades", a, nil, 204, nil)
		call("trades", a, nil, 200, &page)

		if page.Trades[0].Status != "completed" || e.Balance(a) != 9 || e.Balance(b) != 1 {
			t.Fatalf("wrong settlement %+v", page)
		}

		for _, src := range []LimitedSource{first, second} {
			check(e.ListCopy(src, b, 1, 1))
		}

		check(e.ListCopy(third, a, 1, 1))

		copies = nil

		call("inventoryCopies", b, []uint32{first.Id, second.Id, third.Id}, 200, &copies)

		if len(copies) != 2 || len(copies[first.Id]) != 1 || len(copies[second.Id]) != 1 {
			t.Fatalf("inventory should follow traded copies even while listed: %+v", copies)
		}

		for i, owner := range []User{b, a} {
			market, err := e.Resellers(batch, owner)

			check(err)

			if len(market.Copies) != count {
				t.Fatalf("expected %d transferred serials for %s, got %v", count, owner.Id, market.Copies)
			}

			for j, r := range market.Copies {
				if r.First != Quantity(i*count+j+1) || r.Last != r.First {
					t.Fatalf("unexpected serial for %s: %+v", owner.Id, r)
				}
			}
		}
	})
}
