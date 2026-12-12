import { describe, expect, test } from "bun:test"
import types, {
	bodyPartTabTypes,
	catalogTabTypes,
	characterTabTypes,
	typeToNumber,
} from "./assetTypes"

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

	test("catalog and character tabs agree on shared labels", () => {
		for (const [label, type] of Object.entries(catalogTabTypes))
			if (label in characterTabTypes)
				expect(characterTabTypes[label]).toBe(type)
	})

	test("body part tabs are a subset of character tabs", () => {
		for (const [label, type] of Object.entries(bodyPartTabTypes))
			expect(characterTabTypes[label]).toBe(type)
	})
})
