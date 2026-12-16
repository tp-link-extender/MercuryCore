import { describe, expect, test } from "bun:test"
import { Typeahead } from "./typeahead"

const items = ["Apple", "Apricot", "Banana", "Cherry"]

const sleep = (ms: number): Promise<void> =>
	new Promise(resolve => setTimeout(resolve, ms))

describe("Typeahead", () => {
	test("finds the next item starting with the letter", () => {
		const typeahead = new Typeahead()
		expect(typeahead.search("b", items, 0)).toBe(2)
	})

	test("matches the full buffer when letters come quickly", () => {
		const typeahead = new Typeahead()
		expect(typeahead.search("a", items, -1)).toBe(0)
		expect(typeahead.search("p", items, 0)).toBe(0)
		expect(typeahead.search("r", items, 0)).toBe(1)
	})

	test("cycles through matches when one letter is repeated", () => {
		const typeahead = new Typeahead()
		expect(typeahead.search("a", items, -1)).toBe(0)
		expect(typeahead.search("a", items, 0)).toBe(1)
		expect(typeahead.search("a", items, 1)).toBe(0)
	})

	test("wraps around to the first match", () => {
		const typeahead = new Typeahead()
		expect(typeahead.search("c", items, 3)).toBe(3)
	})

	test("returns -1 for non-letters and non-matches", () => {
		const typeahead = new Typeahead()
		expect(typeahead.search("1", items, 0)).toBe(-1)
		expect(typeahead.search("z", items, 0)).toBe(-1)
		expect(typeahead.search("a", [], 0)).toBe(-1)
	})

	test("clears the buffer after the timeout", async () => {
		const typeahead = new Typeahead(10)
		typeahead.search("a", items, -1)
		expect(typeahead.buffer).toBe("a")
		await sleep(30)
		expect(typeahead.buffer).toBe("")
	})
})
