import { describe, expect, test } from "bun:test"
import { formatPlaceDate } from "./formatPlaceDate.ts"

describe("formatPlaceDate", () => {
	test("formats the day, month and year in en-GB", () => {
		expect(formatPlaceDate(new Date(2026, 11, 15, 10))).toBe("15/12/2026")
	})

	test("uses the local day, so a time just after midnight is the new day", () => {
		expect(formatPlaceDate(new Date(2026, 11, 16, 0, 30))).toBe(
			"16/12/2026"
		)
	})

	test("accepts a Date as well as a timestamp or string", () => {
		const date = new Date(2026, 11, 15, 10)
		expect(formatPlaceDate(date)).toBe("15/12/2026")
		expect(formatPlaceDate(date.getTime())).toBe("15/12/2026")
		expect(formatPlaceDate(date.toISOString())).toBe("15/12/2026")
	})
})
