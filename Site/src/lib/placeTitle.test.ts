import { expect, test } from "bun:test"
import { placeTitle } from "./placeTitle.ts"

test("removes the prefix for the place's own version", () => {
	expect(placeTitle("[2013] Crossroads", 2013)).toBe("Crossroads")
})

test("keeps other prefixes and names with nothing after the prefix", () => {
	expect(placeTitle("[2016] Crossroads", 2013)).toBe("[2016] Crossroads")
	expect(placeTitle("[2013] ", 2013)).toBe("[2013] ")
	expect(placeTitle("Crossroads", 2013)).toBe("Crossroads")
})
