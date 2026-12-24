import {
	countOwnersOne,
	inventory,
	ownersMany,
	ownersOne,
	ownsOne,
} from "economy/api"
import type { TransferWithID } from "economy/economy"
import type { Items } from "economy/items"
import {
	type CanOwnOne,
	Group,
	type Item,
	LimitedAsset,
	LimitedSource,
	Package,
	PackageSource,
	UnlimitedAsset,
	UnlimitedSource,
	User,
} from "economy/types"
import { isAssetLike, type OwnerData } from "#lib/economy.ts"
import { m } from "#lib/paraglide/messages.js"
import { ownerRecordsOf, ownerUserOf } from "#lib/server/db/owners.ts"
import { Record } from "#lib/server/surreal.ts"

export const economyConnFailed = "Cannot connect to Economy service"
/** economyConnFailed as shown to a user, in the locale of the request. */
export const economyConnFailedMessage = (): string =>
	m.server_economy_unavailable()

export type ReturnValue<T> = Promise<{ ok: true; value: T } | { ok: false }>
export type ReturnErr = { ok: true } | { ok: false; msg: string }

export type OwnedUser = BasicUser & { id: string }

const ownerUser = (id: string): Promise<OwnedUser | null> => ownerUserOf(id)

async function resolveOwners(
	f: typeof globalThis.fetch,
	list: Item[],
	seen: Set<number>
): Promise<ReturnValue<OwnedUser | null>> {
	// a user owner resolves directly; a package source owner means the item is nested inside a bundle
	const user = list.find(o => o instanceof User)
	if (user) return { ok: true, value: await ownerUser(user.ID) }

	const pkg = list.find(o => o instanceof PackageSource)
	if (pkg) {
		if (seen.has(pkg.ID)) return { ok: true, value: null }
		seen.add(pkg.ID)
		const owners = await ownersOne(f, pkg)
		if (!owners.ok) return owners
		return resolveOwners(f, [...owners.value.set], seen)
	}

	return { ok: true, value: null }
}

/** Resolves the owning user of an item from the Economy service, or null if nobody owns it. */
export async function itemOwner(
	f: typeof globalThis.fetch,
	i: CanOwnOne
): Promise<ReturnValue<OwnedUser | null>> {
	const owners = await ownersOne(f, i)
	if (!owners.ok) return owners
	return resolveOwners(f, [...owners.value.set], new Set())
}

type AssetSource = LimitedSource | PackageSource | UnlimitedSource

interface AssetListing {
	/** Whether the asset is held by a package. Its sales would pay the package's source, which nobody can spend from, so it can only be sold with the package. */
	inPackage: boolean
	owner: OwnedUser | null
	source: AssetSource
}

/** Resolve the source once for both the displayed owner and the purchase. */
export async function assetListing(
	f: typeof globalThis.fetch,
	id: number,
	type: number
): Promise<ReturnValue<AssetListing>> {
	let source: AssetSource =
		type === 32 ? new PackageSource(id) : new UnlimitedSource(id)
	let owners = await ownersOne(f, source)
	if (!owners.ok) return owners
	// Source identity comes from the ledger, even when the creator's profile is missing.
	if (source instanceof UnlimitedSource && owners.value.set.size === 0) {
		const limited = new LimitedSource(id)
		owners = await ownersOne(f, limited)
		if (!owners.ok) return owners
		if (owners.value.set.size > 0) source = limited
	}
	const holders = [...owners.value.set]
	const owner = await resolveOwners(f, holders, new Set())
	if (!owner.ok) return owner
	return {
		ok: true,
		value: {
			inPackage: holders.some(o => o instanceof PackageSource),
			owner: owner.value,
			source,
		},
	}
}

export async function assetOwner(
	f: typeof globalThis.fetch,
	id: number,
	type: number
): Promise<ReturnValue<OwnedUser | null>> {
	const result = await assetListing(f, id, type)
	return result.ok ? { ok: true, value: result.value.owner } : result
}

interface AssetStock {
	available: boolean
	owned: boolean
	sold: bigint
}

export async function assetStock(
	f: typeof globalThis.fetch,
	source: AssetSource,
	user: User
): Promise<ReturnValue<AssetStock>> {
	if (!(source instanceof LimitedSource)) {
		const item = source.Create()
		const [owned, sold] = await Promise.all([
			ownsOne(f, user, item),
			countOwnersOne(f, item),
		])
		if (!owned.ok || !sold.ok) return { ok: false }
		return {
			ok: true,
			value: {
				available: true,
				owned: owned.value,
				sold: BigInt(sold.value),
			},
		}
	}

	// The source holds unsold copies. A single buyer can hold more than 1 copy.
	const owners = await ownersMany(f, source.Create())
	if (!owners.ok) return owners
	let available = false
	let owned = false
	let sold = 0n
	for (const [holder, quantity] of owners.value.map) {
		if (holder instanceof LimitedSource && holder.ID === source.ID) {
			available = quantity > 0n
			continue
		}
		sold += quantity
		if (holder instanceof User && holder.ID === user.ID)
			owned = quantity > 0n
	}
	return { ok: true, value: { available, owned, sold } }
}

export async function ownedAssetIds(
	f: typeof globalThis.fetch,
	userId: string
): Promise<ReturnValue<Set<number>>> {
	const items = await inventory(f, new User(userId))
	if (!items.ok) return items
	return { ok: true, value: ownedIdsFromInventory(items.value) }
}

export function ownedIdsFromInventory(items: Items): Set<number> {
	const ids = new Set<number>()
	for (const item of items.One)
		if (item instanceof UnlimitedAsset || item instanceof Package)
			ids.add(item.ID)
	for (const [item, quantity] of items.Many)
		if (item instanceof LimitedAsset && quantity > 0n) ids.add(item.ID)
	return ids
}

/** Whether a user owns an item, without resolving the owner's profile data. */
export async function ownsItem(
	f: typeof globalThis.fetch,
	userId: string,
	i: CanOwnOne
): Promise<ReturnValue<boolean>> {
	const owners = await ownersOne(f, i)
	if (!owners.ok) return { ok: false }

	return {
		ok: true,
		value: [...owners.value.set].some(
			o => o instanceof User && o.ID === userId
		),
	}
}

/** Collects every owner and item in a list of transfers, since items are named too, such as the sources a transfer creates. */
const partiesOf = (list: TransferWithID[]): Item[] => {
	const parties: Item[] = []
	for (const { Transfer: t } of list)
		for (const s of [t.Send0, t.Send1]) {
			if (s.Owner) parties.push(s.Owner)
			for (const i of s.Items.One) parties.push(i)
			for (const [i] of s.Items.Many) parties.push(i)
		}
	return parties
}

// names come from the records the ids point at, so each kind of party is looked up in its own table
export async function ownerData(list: TransferWithID[]): Promise<OwnerData> {
	const parties = partiesOf(list)

	const assetIDs = new Set(parties.filter(isAssetLike).map(i => i.ID))
	const groupIDs = new Set(
		parties.filter((i): i is Group => i instanceof Group).map(g => g.ID)
	)
	const userIDs = new Set(
		parties.filter((i): i is User => i instanceof User).map(u => u.ID)
	)

	const [users, groups, assets] = await ownerRecordsOf({
		assets: [...assetIDs].map(id => Record("asset", id)),
		groups: [...groupIDs].map(id => Record("group", id)),
		users: [...userIDs].map(id => Record("user", id)),
	})

	return {
		assets: Object.fromEntries(assets.map(a => [a.id, a])),
		groups: Object.fromEntries(groups.map(g => [g.id, g])),
		users: Object.fromEntries(users.map(u => [u.id, u])),
	}
}
