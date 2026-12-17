import { describe, expect, test } from "bun:test"
import { numericUserId } from "./numericUserId"

describe("numericUserId", () => {
	test("is a stable positive signed 32-bit integer", () => {
		const id = numericUserId("a-user-id")
		expect(Number.isInteger(id)).toBe(true)
		expect(id).toBeGreaterThanOrEqual(2)
		expect(id).toBeLessThanOrEqual(2147483647)
		expect(numericUserId("a-user-id")).toBe(id)
	})

	test("differs between ids", () => {
		const ids = new Set(
			Array.from({ length: 1000 }, (_, i) => numericUserId(`id-${i}`))
		)
		expect(ids.size).toBe(1000)
	})
})
