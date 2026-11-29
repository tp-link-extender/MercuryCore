import { describe, expect, test } from "bun:test"
import constantTimeEqual from "./constantTimeEqual"

describe("constantTimeEqual", () => {
	test("matches identical values", () => {
		expect(constantTimeEqual("ticket", "ticket")).toBe(true)
	})

	test("rejects different values of the same length", () => {
		expect(constantTimeEqual("ticket", "tickte")).toBe(false)
	})

	test("rejects different lengths", () => {
		expect(constantTimeEqual("ticket", "tickets")).toBe(false)
	})

	test("never matches a missing or empty secret", () => {
		expect(constantTimeEqual("", "")).toBe(false)
		expect(constantTimeEqual("", "ticket")).toBe(false)
		expect(constantTimeEqual("ticket", "")).toBe(false)
		expect(constantTimeEqual(undefined, undefined)).toBe(false)
		expect(constantTimeEqual(null, "ticket")).toBe(false)
		expect(constantTimeEqual("ticket", undefined)).toBe(false)
	})
})
