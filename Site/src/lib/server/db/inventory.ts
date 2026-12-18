import { dbQuery } from "#lib/server/db/query.ts"
import { withAssetIconVersions } from "#lib/server/images.ts"
import type { RecordId } from "#lib/server/surreal.ts"
import unlimitedAssetsQuery from "./inventory/unlimitedAssets.surql"

export interface InventoryAsset {
	iconVersion: string
	id: number
	name: string
	price: number
	type: number
}

/** Finds the unlimited assets and package sources with these ids, which the inventory lists. */
export async function inventoryAssetsOf(
	ids: RecordId<"asset">[]
): Promise<InventoryAsset[]> {
	const [rows] = await dbQuery<[Omit<InventoryAsset, "iconVersion">[]]>(
		unlimitedAssetsQuery,
		{ ids }
	)
	return withAssetIconVersions(rows)
}
