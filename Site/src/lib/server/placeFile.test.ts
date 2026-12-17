import { describe, expect, test } from "bun:test"
import { isPlaceFileHeader } from "./placeFile"

const bytes = (text: string) => new TextEncoder().encode(text)

describe("isPlaceFileHeader", () => {
	test("accepts binary and XML place files", () => {
		expect(
			isPlaceFileHeader(bytes("<roblox!\u0089\u00ff\r\n\u001a\n"))
		).toBe(true)
		expect(isPlaceFileHeader(bytes('<?xml version="1.0"?><roblox'))).toBe(
			true
		)
		expect(isPlaceFileHeader(bytes("\ufeff  <roblox!rest"))).toBe(true)
		expect(isPlaceFileHeader(bytes("<roblox>"))).toBe(true)
	})

	test("rejects other uploads", () => {
		expect(isPlaceFileHeader(bytes(""))).toBe(false)
		expect(isPlaceFileHeader(bytes("<html><body>hi</body></html>"))).toBe(
			false
		)
		expect(
			isPlaceFileHeader(bytes('<?xml version="1.0"?><html></html>'))
		).toBe(false)
		expect(isPlaceFileHeader(bytes("not a place"))).toBe(false)
		expect(isPlaceFileHeader(bytes("<roblox"))).toBe(false)
	})
})
