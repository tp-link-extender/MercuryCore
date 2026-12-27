import { expect, test } from "bun:test"
import { type } from "arktype"
import {
	assetPriceSchema,
	parseAssetPrice,
	validAssetPrice,
} from "./assetPrice.ts"

const price = type(assetPriceSchema)

test("filters and asset forms accept the full integer price range", () => {
	for (const amount of [0, 999, 1000, 999_999_999]) {
		expect(parseAssetPrice(String(amount))).toBe(amount)
		expect(validAssetPrice(amount)).toBe(true)
		expect(price.allows(amount)).toBe(true)
	}
	for (const amount of [-1, 1.5, 1_000_000_000]) {
		expect(parseAssetPrice(String(amount))).toBeUndefined()
		expect(validAssetPrice(amount)).toBe(false)
		expect(price.allows(amount)).toBe(false)
	}
	for (const raw of [null, "", " ", "1e6", "12abc"])
		expect(parseAssetPrice(raw)).toBeUndefined()
})
