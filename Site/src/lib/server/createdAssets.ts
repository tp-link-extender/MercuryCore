import { inventory, packageContents, type ReturnValue } from "economy/api"
import type { Items } from "economy/items"
import {
	LimitedSource,
	PackageSource,
	UnlimitedAsset,
	UnlimitedSource,
	User,
} from "economy/types"

/** Finds assets whose sources belong to the user, including sources inside their packages. */
export async function createdAssetIds(
	f: typeof globalThis.fetch,
	userId: string,
	options?: { includePackages: boolean }
): ReturnValue<Set<number>> {
	const items = await inventory(f, new User(userId))
	if (!items.ok) return items
	return createdIdsFromInventory(f, items.value, options)
}

export async function createdIdsFromInventory(
	f: typeof globalThis.fetch,
	items: Items,
	{ includePackages = true } = {}
): ReturnValue<Set<number>> {
	const ids = new Set<number>()
	const packages: PackageSource[] = []
	for (const item of items.One)
		if (item instanceof LimitedSource || item instanceof UnlimitedSource)
			ids.add(item.ID)
		else if (includePackages && item instanceof PackageSource)
			packages.push(item)
	const contents = await Promise.all(
		packages.map(pkg => packageContents(f, pkg))
	)
	for (const result of contents) {
		if (!result.ok) return result
		for (const item of result.value)
			if (item instanceof UnlimitedAsset) ids.add(item.ID)
	}
	return { ok: true, value: ids }
}
