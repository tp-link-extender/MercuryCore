import { describe, expect, test } from "bun:test"
import types, { typeToNumber } from "./assetTypes"

describe("assetTypes", () => {
	test("maps each name back to its number", () => {
		for (const [number, name] of Object.entries(types))
			expect(typeToNumber[name]).toBe(Number(number))
	})

	test("gives every type a distinct name", () => {
		expect(new Set(Object.values(types)).size).toBe(
			Object.values(types).length
		)
	})
})
