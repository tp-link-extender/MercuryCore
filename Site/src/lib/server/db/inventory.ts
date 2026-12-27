import { dbQuery } from "#lib/server/db/query.ts"
import { withAssetIconVersions } from "#lib/server/images.ts"
import type { RecordId } from "#lib/server/surreal.ts"
import unlimitedAssetsQuery from "./inventory/unlimitedAssets.surql"

export interface InventoryAsset {
	fileVersion?: string
	iconVersion: string
	id: number
	name: string
}

/** Finds the owned items for the selected inventory tab. */
export async function inventoryAssetsOf(
	ids: RecordId<"asset">[],
	type: number,
	own: boolean
): Promise<InventoryAsset[]> {
	const [rows] = await dbQuery<[Omit<InventoryAsset, "iconVersion">[]]>(
		unlimitedAssetsQuery,
		{ ids, own, type }
	)
	return withAssetIconVersions(rows)
}
