package main

import (
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"strconv"

	. "Economy/ledger"
)

func (s *EconomyServer) changeTradeRoute(w http.ResponseWriter, b *body) {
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

	id, err := s.ChangeTradeWithID(actor, req)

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

func (s *EconomyServer) closeTradesRoute(w http.ResponseWriter, b *body) {
	user := readItem[User](b)
	through := b.uint64("trade cutoff")

	if b.refused(w) {
		return
	}

	acknowledge(w, "close trades", s.CloseTrades(user, int64(through)))
}

func (s *EconomyServer) tradeInventoryRoute(w http.ResponseWriter, b *body) {
	actor := readItem[User](b)
	owner := readItem[User](b)
	id, err := io.ReadAll(b.r)

	if err != nil || len(id) != 0 && !groupIDPattern.Match(id) {
		b.fail("invalid counter ID")
	}

	if b.refused(w) {
		return
	}

	stock, err := s.TradeInventory(actor, owner, string(id))
	if err != nil {
		refuse(w, "trade inventory", err)
		return
	}

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(stock)
}

func (s *EconomyServer) tradeValuesRoute(w http.ResponseWriter, b *body) {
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

	values, err := s.TradeValues(items)
	if err != nil {
		refuse(w, "read trade values", err)
		return
	}

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(values)
}

func (s *EconomyServer) tradesRoute(w http.ResponseWriter, b *body) {
	user := readItem[User](b)

	if b.refused(w) {
		return
	}

	trades, err := s.Trades(user)
	if err != nil {
		refuse(w, "read trades", err)
		return
	}

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(struct {
		Trades []Trade
		Available string
	}{
		Trades: trades,
		Available: strconv.FormatUint(uint64(s.AvailableCurrency(user)), 10),
	})
}
