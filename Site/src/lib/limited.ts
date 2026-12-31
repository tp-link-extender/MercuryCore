import type { LimitedListing } from "economy/api"
import { typeToNumber } from "./assetTypes.ts"

// Selling out and reaching the deadline can both close a sale without changing its revision.
export const saleVersion = (
	sale: Pick<LimitedListing, "Revision" | "Available">
): string => `${sale.Revision}:${sale.Available}`

export const supportsLimited = (type: number): boolean =>
	type === typeToNumber.Face ||
	type === typeToNumber.Gear ||
	type === typeToNumber.Hat ||
	type === typeToNumber.Head

// Expand only the visible rows, even when a single purchase covers a large range.
export function ownedSerials(
	ranges: { First: number; Last: number }[],
	limit: number
): number[] {
	const serials: number[] = []
	for (const { First, Last } of ranges)
		for (let serial = First; serial <= Last; serial++) {
			if (serials.length >= limit) return serials
			serials.push(serial)
		}
	return serials
}

interface InventoryCard<T> {
	asset: T
	serial?: number
}

export function inventoryCards<
	T extends { copies?: { First: number; Last: number }[] },
>(
	assets: T[],
	perItem: number
): { cards: InventoryCard<T>[]; hasMore: boolean } {
	const cards: InventoryCard<T>[] = []
	let hasMore = false
	for (const asset of assets) {
		if (!asset.copies) {
			cards.push({ asset })
			continue
		}
		const serials = ownedSerials(asset.copies, perItem + 1)
		if (serials.length > perItem) hasMore = true
		for (const serial of serials.slice(0, perItem))
			cards.push({ asset, serial })
	}
	return { cards, hasMore }
}

export function saleDeadline(value = "", now = Date.now()): number | undefined {
	if (!value) return 0
	if (!/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(value)) return
	const date = new Date(`${value}:00Z`)
	if (!(date.getTime() > now) || date.toISOString().slice(0, 16) !== value)
		return
	return date.getTime()
}
