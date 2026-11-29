import { describe, expect, test } from "bun:test"
import { successOf } from "./validate"

describe("successOf", () => {
	test("returns a success message", () => {
		expect(successOf({ success: "Saved" })).toBe("Saved")
	})

	test("ignores results that aren't a success message", () => {
		expect(successOf(undefined)).toBeUndefined()
		expect(successOf(null)).toBeUndefined()
		expect(successOf("Saved")).toBeUndefined()
		expect(successOf({})).toBeUndefined()
		expect(successOf({ success: 1 })).toBeUndefined()
		expect(successOf({ msg: "Saved" })).toBeUndefined()
	})
})
