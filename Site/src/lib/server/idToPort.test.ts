import { describe, expect, test } from "bun:test"
import idToPort, { proxyOffset } from "./idToPort"

describe("idToPort", () => {
	test("starts at 10000 and increases with the id", () => {
		expect(idToPort(0)).toBe(10000)
		expect(idToPort(1)).toBe(10001)
		expect(idToPort(proxyOffset - 1)).toBe(34999)
	})

	test("wraps back to the start after the proxy offset", () => {
		expect(idToPort(proxyOffset)).toBe(10000)
		expect(idToPort(proxyOffset + 5)).toBe(10005)
	})

	test("stays within the proxy range", () => {
		for (const id of [0, 1, 12345, 1_000_000, Number.MAX_SAFE_INTEGER])
			expect(idToPort(id)).toBeGreaterThanOrEqual(10000)
	})
})
