export const maxAssetPrice = 999_999_999
export const assetPriceSchema =
	`0 <= number.integer <= ${maxAssetPrice}` as const

export const isFreeListing = (asset: {
	forSale: boolean
	price: number
}): boolean => asset.forSale && asset.price === 0

export const validAssetPrice = (price: number): boolean =>
	Number.isInteger(price) && price >= 0 && price <= maxAssetPrice

export function parseAssetPrice(value: string | null): number | undefined {
	if (!value || !/^\d+$/.test(value)) return
	const price = Number(value)
	if (validAssetPrice(price)) return price
}
