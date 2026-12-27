package main

import (
	. "Economy/ledger"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"strconv"
)

func (e *EconomyServer) tradesRoute(w http.ResponseWriter, b *body) {
	user := readItem[User](b)
	if b.refused(w) {
		return
	}
	trades, err := e.Trades(user)
	if err != nil {
		refuse(w, "read trades", err)
		return
	}
	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(struct {
		Trades    []Trade
		Available string
	}{trades, strconv.FormatUint(uint64(e.AvailableCurrency(user)), 10)})
}

func (e *EconomyServer) closeTradesRoute(w http.ResponseWriter, b *body) {
	user := readItem[User](b)
	through := b.uint64("trade cutoff")
	if b.refused(w) {
		return
	}
	acknowledge(w, "close trades", e.CloseTrades(user, int64(through)))
}

func (e *EconomyServer) tradeInventoryRoute(w http.ResponseWriter, b *body) {
	actor := readItem[User](b)
	owner := readItem[User](b)
	id, err := io.ReadAll(b.r)
	if err != nil || len(id) != 0 && !groupIDPattern.Match(id) {
		b.fail("invalid counter ID")
	}
	if b.refused(w) {
		return
	}
	stock, err := e.TradeInventory(actor, owner, string(id))
	if err != nil {
		refuse(w, "trade inventory", err)
		return
	}
	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(stock)
}

func (e *EconomyServer) tradeValuesRoute(w http.ResponseWriter, b *body) {
	var items []TradeValueRequest
	data, err := io.ReadAll(b.r)
	if err != nil || json.Unmarshal(data, &items) != nil || items == nil {
		fail(w, http.StatusBadRequest, "invalid trade value request")
		return
	}
	for _, item := range items {
		if item.OriginalPrice > 999_999_999 {
			fail(w, http.StatusBadRequest, "invalid original price")
			return
		}
	}
	values, err := e.TradeValues(items)
	if err != nil {
		refuse(w, "read trade values", err)
		return
	}
	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(values)
}

func (e *EconomyServer) changeTradeRoute(w http.ResponseWriter, b *body) {
	actor := readItem[User](b)
	if b.refused(w) {
		return
	}
	var req TradeRequest
	data, err := io.ReadAll(b.r)
	if err != nil || json.Unmarshal(data, &req) != nil {
		fail(w, http.StatusBadRequest, "invalid trade")
		return
	}
	id, err := e.ChangeTradeWithID(actor, req)
	switch {
	case err == nil:
		w.Header().Set("Trade-ID", id)
		w.WriteHeader(http.StatusNoContent)
	case errors.Is(err, ErrTradeFunds):
		fail(w, http.StatusPaymentRequired, "insufficient available currency")
	case errors.Is(err, ErrTradeCopy):
		fail(w, http.StatusConflict, "copy unavailable")
	default:
		acknowledge(w, "change trade", err)
	}
}
