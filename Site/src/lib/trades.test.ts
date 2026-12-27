import { expect, test } from "bun:test"
import type { Trade, TradeSide } from "economy/api"
import {
	itemValue,
	searchTrades,
	tradeLocation,
	tradePage,
	tradeTab,
	validTrade,
} from "./trades.ts"

const side = (...serials: number[]): TradeSide => ({
	Copies: serials.map(Serial => ({ Asset: 123456789, Serial })),
	Currency: 0,
})

test("each serial counts towards item value and currency stays separate", () => {
	const terms = { ...side(1, 2), Currency: 7 }
	const item = { id: 123456789, name: "Hat", type: 8, value: 12 }
	const assets = new Map([[item.id, item]])
	expect(itemValue(terms, assets)).toBe(24)
	item.value = 0
	expect(itemValue(terms, assets)).toBe(0)
	expect(itemValue(terms, new Map())).toBeUndefined()
})

test("trades require unique copies and something on both sides", () => {
	expect(validTrade(side(1), side(2))).toBe(true)
	expect(validTrade(side(1), side(1))).toBe(false)
	expect(validTrade(side(1, 1), side(2))).toBe(false)
	expect(validTrade(side(1), side())).toBe(false)
	expect(validTrade(side(1, 2, 3, 4, 5), side(6, 7, 8, 9, 10))).toBe(true)
	const cash = { Copies: [], Currency: 5 }
	expect(validTrade(cash, side(1))).toBe(true)
	expect(validTrade(cash, cash)).toBe(false)
	expect(validTrade({ ...cash, Currency: -1 }, side(1))).toBe(false)
})

test("only pending offers change tabs with the viewer", () => {
	const trade: Trade = {
		Created: 0,
		Expires: 1,
		Give: side(1),
		ID: "example",
		Receive: side(2),
		Recipient: "b",
		Sender: "a",
		Status: "pending",
	}
	expect(tradeTab(trade, "a")).toBe("sent")
	expect(tradeTab(trade, "b")).toBe("received")
	expect(tradeTab({ ...trade, Status: "countered" }, "b")).toBeUndefined()
	expect(tradeTab({ ...trade, Status: "completed" }, "a")).toBe("completed")
})

test("a declined counter appears once for both users alongside separate trades", () => {
	const original: Trade = {
		Created: 0,
		Expires: 1,
		Give: side(1),
		ID: "first",
		Receive: side(2),
		Recipient: "b",
		Sender: "a",
		Status: "countered",
	}
	const counter: Trade = {
		...original,
		Give: side(2),
		ID: "reply",
		Receive: side(3),
		Recipient: "a",
		Sender: "b",
		Status: "declined",
	}
	const separate: Trade = { ...original, ID: "other", Status: "expired" }
	for (const user of ["a", "b"]) {
		const closed = [counter, original, separate].filter(
			trade => tradeTab(trade, user) === "closed"
		)
		expect(closed).toEqual([counter, separate])
	}
})

test("each trade tab searches only the other user's username", () => {
	const profiles = new Map([
		["a", "Taskmanager"],
		["b", "CobaltFinch_92d4f0"],
		["c", "AmberOtter"],
	])
	const sent: Trade = {
		Created: 0,
		Expires: 1,
		Give: side(1),
		ID: "offer",
		Receive: side(2),
		Recipient: "b",
		Sender: "a",
		Status: "pending",
	}
	const received: Trade = {
		...sent,
		ID: "reply",
		Recipient: "a",
		Sender: "b",
	}
	const completed: Trade = { ...sent, ID: "done", Status: "completed" }
	const closed: Trade = { ...received, ID: "end", Status: "declined" }
	const rows: Trade[] = [
		sent,
		received,
		completed,
		closed,
		{ ...sent, ID: "cobalt", Recipient: "c" },
	]
	for (const expected of [sent, received, completed, closed]) {
		const tab = rows.filter(
			row => tradeTab(row, "a") === tradeTab(expected, "a")
		)
		expect(searchTrades(tab, "a", profiles, "  FINCH_92 ")).toEqual([
			expected,
		])
	}
	expect(searchTrades(rows, "a", profiles, "cobalt")).toEqual([
		sent,
		received,
		completed,
		closed,
	])
	for (const query of ["Taskmanager", "declined", "123456789", "offer"])
		expect(searchTrades(rows, "a", profiles, query)).toEqual([])
	expect(searchTrades(rows, "a", new Map(), "finch")).toEqual([])
	expect(searchTrades(rows, "a", profiles, "  ")).toEqual(rows)
})

test("trade pages contain up to 20 matches in their original order", () => {
	const profiles = new Map([
		["b", "CobaltFinch"],
		["c", "AmberOtter"],
	])
	const trades = Array.from(
		{ length: 81 },
		(_, index): Trade => ({
			Created: 81 - index,
			Expires: 100,
			Give: side(1),
			ID: String(index),
			Receive: side(2),
			Recipient: index % 2 ? "c" : "b",
			Sender: "a",
			Status: "completed",
		})
	)
	const matches = searchTrades(trades, "a", profiles, "finch")
	const first = tradePage(matches, 1)
	const second = tradePage(matches, 2)
	const last = tradePage(matches, 3)
	expect(first).toMatchObject({ offset: 0, pages: 3, resultCount: 41 })
	expect(first.rows).toHaveLength(20)
	expect(second.offset).toBe(20)
	expect(second.rows).toHaveLength(20)
	expect(last.offset).toBe(40)
	expect(last.rows).toEqual([trades[80]])
	expect([...first.rows, ...second.rows, ...last.rows]).toEqual(matches)
	expect(tradePage(matches.slice(0, 20), 1).pages).toBe(1)
	expect(tradePage([], 1)).toEqual({
		offset: 0,
		pages: 1,
		resultCount: 0,
		rows: [],
	})
})

test("notification links follow counteroffers through pagination and the final outcome", () => {
	const sent: Trade = {
		CounterID: "two",
		Created: 0,
		Expires: 1,
		Give: side(1),
		ID: "one",
		Receive: side(2),
		Recipient: "b",
		Sender: "a",
		Status: "countered",
	}
	const counter: Trade = {
		...sent,
		CounterID: "three",
		ID: "two",
		Recipient: "a",
		Sender: "b",
	}
	const latest: Trade = {
		...sent,
		CounterID: undefined,
		ID: "three",
		Status: "pending",
	}
	const newer = Array.from({ length: 20 }, (_, index) => ({
		...latest,
		ID: String(index),
	}))
	const offers = [...newer, latest, counter, sent]
	expect(tradeLocation(offers, "b", "one")).toBe(
		"/trades?tab=received&p=2#trade-three"
	)
	expect(tradeLocation(offers, "a", "two")).toBe(
		"/trades?tab=sent&p=2#trade-three"
	)
	latest.Status = "completed"
	expect(tradeLocation(offers, "a", "three")).toBe(
		"/trades?tab=completed&p=1#trade-three"
	)
	latest.Status = "declined"
	expect(tradeLocation(offers, "b", "one")).toBe(
		"/trades?tab=closed&p=1#trade-three"
	)
	expect(tradeLocation(offers, "a", "missing")).toBe("/trades")
})
