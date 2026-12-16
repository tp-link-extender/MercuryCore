import { describe, expect, test } from "bun:test"
import {
	brickColours,
	brickColoursStrings,
	brickNames,
	brickToHex,
} from "./brickColours"

describe("brickColours", () => {
	test("lists every colour once", () => {
		expect(new Set(brickColours).size).toBe(brickColours.length)
	})

	test("has a hex value for every colour and nothing else", () => {
		const hexes = Object.keys(brickToHex).map(Number)
		expect(new Set(hexes)).toEqual(new Set(brickColours))
	})

	test("has a name for every colour and nothing else", () => {
		const names = Object.keys(brickNames).map(Number)
		expect(new Set(names)).toEqual(new Set(brickColours))
	})

	test("has matching string forms for every colour", () => {
		expect(brickColours.map(String)).toEqual([...brickColoursStrings])
	})

	test("stores each hex without a leading hash", () => {
		for (const hex of Object.values(brickToHex))
			expect(hex).toMatch(/^[0-9a-f]{6}$/)
	})
})
