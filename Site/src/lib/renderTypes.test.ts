import { expect, test } from "bun:test"
import { typeToNumber } from "./assetTypes.ts"
import { renderTypeOf } from "./renderTypes.ts"

test("Gear uses the model renderer on creation and Catalog rerender", () => {
	expect(renderTypeOf(typeToNumber.Gear, false)).toBe("Model")
	expect(renderTypeOf(typeToNumber.Gear)).toBe("Model")
})
