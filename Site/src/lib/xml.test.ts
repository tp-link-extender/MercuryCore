import { describe, expect, test } from "bun:test"
import { isXML } from "./server/xml"

const bytes = (text: string) => new TextEncoder().encode(text).buffer

describe("isXML", () => {
	test("accepts documents that start with the Roblox XML root", () => {
		expect(isXML(bytes("<roblox version='4'>"))).toBe(true)
		expect(isXML(bytes("<roblox "))).toBe(true)
	})

	test("rejects the binary format, which starts with the same prefix", () => {
		expect(isXML(bytes("<roblox!"))).toBe(false)
	})

	test("rejects short and unrelated content", () => {
		expect(isXML(bytes("<roblo"))).toBe(false)
		expect(isXML(new ArrayBuffer(0))).toBe(false)
		expect(isXML(bytes("<html><body></body></html>"))).toBe(false)
	})
})
