import { inventory } from "economy/api"
import { User } from "economy/types"
import { createdIdsFromInventory } from "#lib/server/createdAssets.ts"
import { ownedAssetsFromInventory } from "#lib/server/ownedAssets.ts"

/** Creators can hold the source without a separate copy. Library excludes package contents. */
export async function toolboxIds(
	f: typeof fetch,
	userId: string,
	includePackages: boolean
): Promise<Set<number>> {
	const items = await inventory(f, new User(userId))
	if (!items.ok) throw new Error("Inventory unavailable")
	const created = await createdIdsFromInventory(f, items.value, {
		includePackages,
	})
	if (!created.ok) throw new Error("Asset sources unavailable")
	return ownedAssetsFromInventory(items.value).ids.union(created.value)
}
