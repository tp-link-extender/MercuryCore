import { describe, expect, test } from "bun:test"
import { toRawId } from "./recordId"

describe("toRawId", () => {
	test("reads the id from a string", () => {
		expect(toRawId("abc")).toBe("abc")
		expect(toRawId(" user:abc ")).toBe("abc")
		expect(toRawId("user:a:b")).toBe("b")
	})

	test("returns nothing for missing values", () => {
		expect(toRawId(null)).toBe("")
		expect(toRawId(undefined)).toBe("")
		expect(toRawId({})).toBe("")
		expect(toRawId([])).toBe("")
	})

	test("stringifies primitives", () => {
		expect(toRawId(12)).toBe("12")
		expect(toRawId(12n)).toBe("12")
		expect(toRawId(true)).toBe("true")
		expect(toRawId(Symbol("sym"))).toBe("sym")
	})

	test("reads the id or table from a record object", () => {
		expect(toRawId({ id: "user:abc" })).toBe("abc")
		expect(toRawId({ id: 7 })).toBe("7")
		expect(toRawId({ id: { id: "x" }, tb: "user" })).toBe("x")
		expect(toRawId({ tb: "user" })).toBe("user")
	})
})
