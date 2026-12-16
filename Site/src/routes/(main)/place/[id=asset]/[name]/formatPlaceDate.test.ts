import { describe, expect, test } from "bun:test"
import { formatPlaceDate } from "./formatPlaceDate.ts"

describe("formatPlaceDate", () => {
	test("formats the day, month and year in en-GB", () => {
		expect(formatPlaceDate("2026-12-15T10:00:00Z")).toBe("15/12/2026")
	})

	test("uses UTC, so the day doesn't depend on the host time zone", () => {
		// 23:30 on the 15th at UTC-2 is 01:30 on the 16th in UTC
		expect(formatPlaceDate("2026-12-15T23:30:00-02:00")).toBe("16/12/2026")
	})

	test("accepts a Date as well as a timestamp or string", () => {
		const date = new Date("2026-12-15T10:00:00Z")
		expect(formatPlaceDate(date)).toBe("15/12/2026")
		expect(formatPlaceDate(date.getTime())).toBe("15/12/2026")
	})
})
