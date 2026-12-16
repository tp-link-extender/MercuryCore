import { describe, expect, test } from "bun:test"
import { pageNumber } from "./pageNumber"

describe("pageNumber", () => {
	test("reads positive page numbers", () => {
		expect(pageNumber("1")).toBe(1)
		expect(pageNumber("42")).toBe(42)
	})

	test("uses the first page when no page is given", () => {
		expect(pageNumber(undefined)).toBe(1)
		expect(pageNumber(null)).toBe(1)
		expect(pageNumber("")).toBe(1)
	})

	test("rounds fractions like the database offset expects", () => {
		expect(pageNumber("2.4")).toBe(2)
		expect(pageNumber("2.6")).toBe(3)
	})

	test("sends values that aren't safe positive integers to the first page", () => {
		for (const value of [
			"0",
			"-1",
			"abc",
			"NaN",
			"Infinity",
			"1e309",
			"9007199254740993",
		])
			expect(pageNumber(value)).toBe(1)
	})
})
