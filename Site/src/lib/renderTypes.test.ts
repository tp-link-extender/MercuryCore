import { expect, test } from "bun:test"
import { typeToNumber } from "./assetTypes.ts"
import { canRerenderAsset, renderTypeOf } from "./renderTypes.ts"

test("only administrators can rerender eligible Catalog and Library items", () => {
	const hat = { type: typeToNumber.Hat, visibility: "Visible" }
	for (const level of [0, 1, 2, 3, 4])
		expect(canRerenderAsset(level, hat)).toBe(false)
	expect(canRerenderAsset(5, hat)).toBe(true)
	expect(canRerenderAsset(5, { ...hat, visibility: "Moderated" })).toBe(false)
	expect(canRerenderAsset(5, { ...hat, type: typeToNumber.Decal })).toBe(
		false
	)
	expect(canRerenderAsset(5, { ...hat, type: typeToNumber.Model })).toBe(true)
	expect(
		canRerenderAsset(5, { type: typeToNumber.Model, visibility: "Pending" })
	).toBe(false)
})

test("Gear uses the model renderer on creation and Catalog rerender", () => {
	expect(renderTypeOf(typeToNumber.Gear, false)).toBe("Model")
	expect(renderTypeOf(typeToNumber.Gear)).toBe("Model")
})
