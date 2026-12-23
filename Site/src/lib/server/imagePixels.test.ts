import { describe, expect, test } from "bun:test"
import { assertImagePixelLimit } from "./imagePixels"

describe("assertImagePixelLimit", () => {
	test("accepts images at the pixel limit", () => {
		expect(() =>
			assertImagePixelLimit({ height: 4096, width: 4096 })
		).not.toThrow()
	})

	test("rejects images over the pixel limit", () => {
		expect(() =>
			assertImagePixelLimit({ height: 4096, width: 4097 })
		).toThrow("decoded-pixel limit")
	})

	test("counts all pages of a multi-page image", () => {
		expect(() =>
			assertImagePixelLimit({ height: 3000, pages: 2, width: 3000 })
		).toThrow("decoded-pixel limit")
	})

	test("rejects invalid image dimensions", () => {
		expect(() => assertImagePixelLimit({ height: 1, width: 0 })).toThrow(
			"decoded-pixel limit"
		)
	})
})
