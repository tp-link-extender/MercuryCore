import { describe, expect, test } from "bun:test"
import { couldMatch, encode } from "./urlName"

describe("encode", () => {
	test("replaces runs of unsupported characters with one hyphen", () => {
		expect(encode("Hello, World!")).toBe("Hello-World-")
		expect(encode("a  b---c")).toBe("a-b-c")
		expect(encode("Simple Name")).toBe("Simple-Name")
	})

	test("keeps letters and digits", () => {
		expect(encode("Place123")).toBe("Place123")
	})

	test("replaces letters outside ASCII", () => {
		expect(encode("Café")).toBe("Caf-")
	})
})

describe("couldMatch", () => {
	test("matches a name against its encoded form", () => {
		expect(couldMatch("My Place", "My-Place")).toBe(true)
		expect(couldMatch("My Place", "my-place")).toBe(false)
	})

	test("rejects a different name", () => {
		expect(couldMatch("My Place", "My-Place-2")).toBe(false)
	})
})
