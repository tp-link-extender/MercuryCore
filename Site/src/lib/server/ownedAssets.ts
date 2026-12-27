import type { Items } from "economy/items"
import { LimitedAsset, Package, UnlimitedAsset } from "economy/types"

export interface OwnedAssets {
	ids: Set<number>
	limitedIds: Set<number>
}

export function ownedAssetsFromInventory(items: Items): OwnedAssets {
	const ids = new Set<number>()
	const limitedIds = new Set<number>()
	for (const item of items.One)
		if (item instanceof UnlimitedAsset || item instanceof Package)
			ids.add(item.ID)
	for (const [item, quantity] of items.Many) {
		if (!(item instanceof LimitedAsset) || quantity <= 0n) continue
		ids.add(item.ID)
		limitedIds.add(item.ID)
	}
	return { ids, limitedIds }
}
