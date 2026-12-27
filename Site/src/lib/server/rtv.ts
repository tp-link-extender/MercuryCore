import { error } from "@sveltejs/kit"
import { tradeValues } from "economy/api"
import type { Items } from "economy/items"
import { LimitedAsset } from "economy/types"
import { tradeAssets } from "#lib/server/db/trades.ts"
import { economyConnFailedMessage } from "#lib/server/economy.ts"
import type { TradeAsset } from "#lib/trades.ts"

export async function valuedAssets(
	f: typeof fetch,
	ids: number[]
): Promise<Map<number, TradeAsset>> {
	const assets = await tradeAssets(ids)
	const values = new Map<number, TradeAsset>()
	// Keep each request below Economy's body limit even for large collections.
	for (let offset = 0; offset < assets.length; offset += 10000) {
		const batch = assets.slice(offset, offset + 10000)
		const result = await tradeValues(
			f,
			batch.map(asset => ({
				ID: asset.id,
				OriginalPrice: asset.originalPrice,
			}))
		)
		if (!result.ok) error(500, economyConnFailedMessage())
		const prices = new Map(result.value.map(item => [item.ID, item.RTV]))
		for (const { id, name, type } of batch) {
			const value = prices.get(id)
			if (value != null) values.set(id, { id, name, type, value })
		}
	}
	return values
}

export async function inventoryRTV(
	f: typeof fetch,
	items: Items
): Promise<bigint> {
	const copies = new Map<number, bigint>()
	for (const [item, quantity] of items.Many)
		if (item instanceof LimitedAsset && quantity > 0n)
			copies.set(item.ID, quantity)
	const assets = await valuedAssets(f, [...copies.keys()])
	let total = 0n
	for (const [id, quantity] of copies)
		total += BigInt(assets.get(id)?.value ?? 0) * quantity
	return total
}
