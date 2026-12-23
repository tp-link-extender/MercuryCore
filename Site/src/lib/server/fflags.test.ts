import { describe, expect, test } from "bun:test"
import { coerceFlag } from "./coerceFlag.ts"

describe("coerceFlag", () => {
	test("keeps a number flag a number", () => {
		expect(coerceFlag(12, "30")).toBe(30)
	})

	test("keeps a text flag as text, even when the new value is a number", () => {
		expect(coerceFlag("True", "30")).toBe("30")
	})

	test("keeps text as text when the flag was a number and the new value isn't one", () => {
		expect(coerceFlag(12, "abc")).toBe("abc")
	})

	test("doesn't turn a blank value into zero", () => {
		expect(coerceFlag(12, "  ")).toBe("  ")
	})

	test("keeps a new flag as text", () => {
		expect(coerceFlag(undefined, "30")).toBe("30")
	})
})
