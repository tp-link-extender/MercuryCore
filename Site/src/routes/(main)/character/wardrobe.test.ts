import { expect, test } from "bun:test"
import { outfitAction } from "./outfitAction.ts"
import { outfitSchema } from "./outfitSchema.ts"
import { equippedItems, itemsIn, wornItems } from "./wardrobe.ts"

test("saving an outfit sends only fields accepted by the command", () => {
	const payload = outfitAction("save", "Casual")
	expect(Object.hasOwn(payload, "id")).toBe(false)
	expect(outfitSchema.assert(payload)).toEqual({
		action: "save",
		name: "Casual",
	})
	expect(
		outfitSchema.assert(outfitAction("rename", "Winter", "abc")).id
	).toBe("abc")
})

const inventory = [8, 8, 27, 28, 32].map((type, i) => ({
	bought: i === 0 ? 200 : undefined,
	iconVersion: "",
	id: i + 1,
	limited: false,
	name: "item",
	type,
}))
const packages = new Map([[5, [3, 4]]])
test("Recent combines purchases and equips, excludes untouched items and includes body parts", () => {
	const rows = equippedItems(inventory, packages, {
		recent: new Map([
			[3, 300],
			[1, 100],
		]),
		worn: new Set([1]),
	})
	expect(itemsIn(rows, "All").map(a => a.id)).toEqual([3, 1])
	expect(itemsIn(rows, "Equipped").map(a => a.id)).toEqual([3, 1])
	expect(itemsIn(rows, "Bought").map(a => a.id)).toEqual([1])
	expect(itemsIn(rows, "Hats").map(a => a.id)).toEqual([1, 2])
})
test("only a complete set of worn parts is grouped into a package", () => {
	for (const ids of [[3], [3, 4]]) {
		const rows = equippedItems(inventory, packages, {
			recent: new Map(),
			worn: new Set(ids),
		})
		expect(wornItems(rows, packages).map(a => a.id)).toEqual(
			ids.length === 1 ? [3] : [5]
		)
	}
})
