import { describe, expect, test } from "bun:test"
import { formatLocalDate } from "./formatLocalDate.ts"

describe("formatLocalDate", () => {
	test("uses the visitor's locale for notification timestamps", () => {
		const date = new Date(2026, 11, 15, 14, 35)
		expect(formatLocalDate(date, true)).toBe(date.toLocaleString())
	})

	test("formats the day, month and year in en-GB", () => {
		expect(formatLocalDate(new Date(2026, 11, 15, 10))).toBe("15/12/2026")
	})

	test("uses the local day, so a time just after midnight is the new day", () => {
		expect(formatLocalDate(new Date(2026, 11, 16, 0, 30))).toBe(
			"16/12/2026"
		)
	})

	test("accepts a Date as well as a timestamp or string", () => {
		const date = new Date(2026, 11, 15, 10)
		expect(formatLocalDate(date)).toBe("15/12/2026")
		expect(formatLocalDate(date.getTime())).toBe("15/12/2026")
		expect(formatLocalDate(date.toISOString())).toBe("15/12/2026")
	})
})
