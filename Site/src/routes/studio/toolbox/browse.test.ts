import { expect, test } from "bun:test"
import { isFreeListing, readFilters, toolboxLink } from "./browse.ts"

test("only free, on-sale listings allow insertion without ownership", () => {
	expect(isFreeListing({ forSale: true, price: 0 })).toBe(true)
	expect(isFreeListing({ forSale: true, price: 999 })).toBe(false)
	expect(isFreeListing({ forSale: false, price: 0 })).toBe(false)
})

const dock = "https://mercs.dev/studio/toolbox"

test("opening the dock defaults to the signed-in user's models", () => {
	expect(
		readFilters(
			new URL(`${dock}?tab=other&category=__proto__&p=1e309&paid=true`)
		)
	).toEqual({
		category: "Models",
		legacy: false,
		library: false,
		page: 1,
		paid: false,
		search: "",
	})
})

test("links keep the search inside the dock and preserve filters across pages", () => {
	const filters = readFilters(
		new URL(`${dock}?studio=2013&tab=library&category=Meshes&paid=1&p=3`)
	)
	filters.search = "C++ & trees #1 / 木?tab=mine"
	const next = new URL(toolboxLink(filters), dock)
	expect(next.origin + next.pathname).toBe(dock)
	expect(readFilters(next)).toEqual(filters)
	expect(filters.library && filters.paid).toBe(true)
	expect(filters.legacy).toBe(true)
	expect(filters.page).toBe(3)
	expect(filters.category).toBe("Meshes")
})

test("search and pagination stay bounded", () => {
	const filters = readFilters(
		new URL(`${dock}?p=999999999&q=+${"a".repeat(150)}`)
	)
	expect(filters.page).toBe(1)
	expect(filters.search).toBe("a".repeat(100))
})
