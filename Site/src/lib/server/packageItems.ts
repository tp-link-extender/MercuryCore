// Utilities for working with packages (asset type 32)
// A package's contents live in the Economy service, not the database: the package source holds the source for each of its contents, and can report them flattened however deeply they nest.

import { error } from "@sveltejs/kit"
import {
	packageItems as allPackageItems,
	inventory,
	packageContents,
} from "economy/api"
import {
	type CanOwnOne,
	type Item,
	Package,
	PackageSource,
	UnlimitedAsset,
	User,
} from "economy/types"
import { packageRowsOf } from "#lib/server/db/catalog.ts"
import { economyConnFailed } from "#lib/server/economy.ts"
import { Record } from "#lib/server/surreal.ts"

export interface PackageItem {
	fileVersion?: string
	id: number
	name: string
	owned: boolean
	type: number
	visibility: string
}

/** An item type the Economy service can report ownership of. */
type OwnedItem = CanOwnOne & { ID: number }

const isOwnedItem = (i: Item): i is OwnedItem =>
	i instanceof UnlimitedAsset || i instanceof Package

const itemIds = (items: ItemsOneLike): number[] =>
	[...items.set].filter(isOwnedItem).map(i => i.ID)

interface ItemsOneLike {
	set: Set<Item>
}

// The Economy service is the only authority on who owns what, so ownership for the whole bundle is resolved in one inventory read rather than a query per item.
async function ownedIds(
	f: typeof globalThis.fetch,
	userId: string
): Promise<Set<number>> {
	const inv = await inventory(f, new User(userId))
	if (!inv.ok) throw new Error(economyConnFailed)

	return new Set(itemIds(inv.value.One))
}

/**
 * Lists the ids of every asset inside any package, which search hides as they are sold as part of their bundles.
 * @param f fetch, for talking to the Economy service.
 */
export async function packageItemIds(
	f: typeof globalThis.fetch
): Promise<number[]> {
	const items = await allPackageItems(f)
	if (!items.ok) error(500, economyConnFailed)

	return [...items.value.set]
		.filter(i => i instanceof UnlimitedAsset)
		.map(i => i.ID)
}

/**
 * Returns every asset a package contains, including everything inside nested packages.
 * @param f fetch, for talking to the Economy service.
 * @param id The id of the package asset, which is also its package source id.
 * @param userId The id of the user, to determine whether they own each item. Omit to leave
 * ownership unresolved, for callers with no user or that don't need it.
 * @returns A flat list of package items, excluding the package itself.
 */
export async function packageItems(
	f: typeof globalThis.fetch,
	id: number,
	userId?: string
): Promise<PackageItem[]> {
	const [contents, owned] = await Promise.all([
		packageContents(f, new PackageSource(id)),
		userId ? ownedIds(f, userId) : undefined,
	])
	if (!contents.ok) throw new Error(economyConnFailed)

	// the ledger reports the package itself first; the caller only wants what's inside it
	const ids = itemIds(contents.value).filter(itemId => itemId !== id)
	if (ids.length === 0) return []

	// the ledger knows which assets exist, the database knows their name, type and visibility
	const rows = await packageRowsOf(ids.map(itemId => Record("asset", itemId)))

	return rows.map(row =>
		Object.assign(row, { owned: owned?.has(row.id) ?? false })
	)
}
