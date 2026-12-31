import { expect, test } from "bun:test"
import {
	inventoryCards,
	ownedSerials,
	saleDeadline,
	saleVersion,
	supportsLimited,
} from "./limited.ts"

test("inventory keeps each serial with its own asset, including gaps and matching numbers on other assets", () => {
	const assets = [
		{
			copies: [
				{ First: 3, Last: 4 },
				{ First: 6, Last: 6 },
			],
			id: 10,
		},
		{ copies: [{ First: 3, Last: 3 }], id: 11 },
		{ copies: undefined, id: 12 },
		{ copies: [], id: 13 },
	]
	const { cards, hasMore } = inventoryCards(assets, 3)
	expect(cards.map(({ asset, serial }) => [asset.id, serial])).toEqual([
		[10, 3],
		[10, 4],
		[10, 6],
		[11, 3],
		[12, undefined],
	])
	expect(hasMore).toBe(false)
	const batch = inventoryCards(assets, 2)
	expect(batch.cards.map(card => card.serial)).toEqual([3, 4, 3, undefined])
	expect(batch.hasMore).toBe(true)
})

test("each owned copy has a row, skipping gaps and bounding large batches", () => {
	const ranges = [
		{ First: 1, Last: 4 },
		{ First: 7, Last: 7 },
		{ First: 10, Last: Number.MAX_SAFE_INTEGER },
	]
	expect(ownedSerials(ranges, 4)).toEqual([1, 2, 3, 4])
	expect(ownedSerials(ranges, 7)).toEqual([1, 2, 3, 4, 7, 10, 11])
	expect(ownedSerials([], 25)).toEqual([])
})

test("only Hats, Heads, Faces, and Gear support Limiteds", () => {
	for (const id of [8, 17, 18, 19]) expect(supportsLimited(id)).toBe(true)
	for (const id of [1, 2, 3, 4, 5, 10, 11, 12, 13, 32])
		expect(supportsLimited(id)).toBe(false)
})

test("Limited edits become stale when the sale expires or sells out even without a new revision", () => {
	const open = saleVersion({ Available: true, Revision: 5 })
	expect(saleVersion({ Available: false, Revision: 5 })).not.toBe(open)
	expect(saleVersion({ Available: true, Revision: 6 })).not.toBe(open)
})

test("deadlines must be real future UTC minutes", () => {
	const now = Date.parse("2026-12-26T12:00Z")
	expect(saleDeadline("", now)).toBe(0)
	expect(saleDeadline("2026-12-26T12:01", now)).toBe(now + 60_000)
	for (const value of [
		"2026-12-26T12:00",
		"2026-12-26T11:59",
		"2027-02-29T10:00",
		"bad",
	])
		expect(saleDeadline(value, now)).toBeUndefined()
})
