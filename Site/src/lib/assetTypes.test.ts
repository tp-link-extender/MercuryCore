import { describe, expect, test } from "bun:test"
import types, {
	bodyPartTabTypes,
	catalogTabTypes,
	characterTabTypes,
	inventoryTabs,
	inventoryTabTypes,
	libraryTabs,
	libraryTabTypes,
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

	test("inventory opens on Hats and includes each Catalog and Library type once", () => {
		expect(inventoryTabs[0]).toBe("Hats")
		expect(Object.keys(inventoryTabTypes).sort()).toEqual(
			[...inventoryTabs].sort()
		)
		expect(inventoryTabTypes).toEqual({
			...catalogTabTypes,
			...libraryTabTypes,
		})
	})

	test("body part tabs are a subset of character tabs", () => {
		for (const [label, type] of Object.entries(bodyPartTabTypes))
			expect(characterTabTypes[label]).toBe(type)
	})

	test("the library has its own browse asset types", () => {
		expect(types[5]).toBe("Script")
		expect(libraryTabs).toEqual([
			"Decals",
			"Models",
			"Meshes",
			"Audio",
			"Scripts",
		])
		expect(new Set<string>(libraryTabs)).toEqual(
			new Set(Object.keys(libraryTabTypes))
		)
		expect(libraryTabTypes).toEqual({
			Audio: typeToNumber.Audio,
			Decals: typeToNumber.Decal,
			Meshes: typeToNumber.Mesh,
			Models: typeToNumber.Model,
			Scripts: typeToNumber.Script,
		})
		for (const type of Object.values(libraryTabTypes))
			expect(Object.values(catalogTabTypes)).not.toContain(type)
	})
})
