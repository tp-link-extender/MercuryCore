import { describe, expect, test } from "bun:test"
import { assetRegex, idRegex, intRegex } from "./paramTests"

describe("intRegex", () => {
	test("accepts whole numbers", () => {
		expect(intRegex.test("0")).toBe(true)
		expect(intRegex.test("123")).toBe(true)
	})

	test("rejects signs, spaces and empty values", () => {
		for (const value of ["", "-1", "+1", "1.5", " 1", "1 "])
			expect(intRegex.test(value)).toBe(false)
	})
})

describe("assetRegex", () => {
	test("accepts exactly 9 digits", () => {
		expect(assetRegex.test("123456789")).toBe(true)
	})

	test("rejects other lengths and characters", () => {
		for (const value of ["12345678", "1234567890", "12345678a", ""])
			expect(assetRegex.test(value)).toBe(false)
	})
})

describe("idRegex", () => {
	test("accepts 20 lowercase alphanumeric characters", () => {
		expect(idRegex.test("0123456789abcdefghij")).toBe(true)
	})

	test("rejects other lengths, characters and cases", () => {
		for (const value of [
			"",
			"0123456789abcdefghi",
			"0123456789abcdefghijk",
			"0123456789ABCDEFGHIJ",
			"0123456789abcdefghi-",
		])
			expect(idRegex.test(value)).toBe(false)
	})
})
