import {
	assetCreators,
	countOwnersOne,
	inventory,
	type LimitedListing,
	limitedListings,
	ownersOne,
	ownsOne,
	placeOwners,
	type ResalePage,
	resellers,
} from "economy/api"
import type { TransferWithID } from "economy/economy"
import {
	type CanOwnOne,
	Group,
	type Item,
	LimitedSource,
	PackageSource,
	UnlimitedSource,
	User,
} from "economy/types"
import { isAssetLike, type OwnerData } from "#lib/economy.ts"
import { m } from "#lib/paraglide/messages.js"
import {
	type OwnerUser,
	ownerRecordsOf,
	ownerUserOf,
} from "#lib/server/db/owners.ts"
import { Record } from "#lib/server/surreal.ts"
import { type OwnedAssets, ownedAssetsFromInventory } from "./ownedAssets.ts"

export const economyConnFailed = "Cannot connect to Economy service"
/** economyConnFailed as shown to a user, in the locale of the request. */
export const economyConnFailedMessage = (): string =>
	m.server_economy_unavailable()

export type ReturnValue<T> = Promise<{ ok: true; value: T } | { ok: false }>
export type ReturnErr = { ok: true } | { ok: false; msg: string }

export type OwnedUser = OwnerUser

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

export const assetCreatorNames = (
	fetch: typeof globalThis.fetch,
	ids: number[]
): Promise<Map<number, string>> => ownerNames(fetch, ids, assetCreators)

export const placeOwnerNames = (
	fetch: typeof globalThis.fetch,
	ids: number[]
): Promise<Map<number, string>> => ownerNames(fetch, ids, placeOwners)

async function ownerNames(
	fetch: typeof globalThis.fetch,
	ids: number[],
	lookup: typeof placeOwners
): Promise<Map<number, string>> {
	const names = new Map<number, string>()
	if (ids.length === 0) return names
	const owners = await lookup(fetch, ids)
	if (!owners.ok) return names
	const accounts = new Set(
		Object.values(owners.value).filter(id => id != null)
	)
	if (accounts.size === 0) return names
	const [users] = await ownerRecordsOf({
		assets: [],
		groups: [],
		users: Array.from(accounts, id => Record("user", id)),
	})
	const usernames = new Map(users.map(user => [user.id, user.username]))
	for (const id of ids) {
		const owner = owners.value[id]
		const name = owner && usernames.get(owner)
		if (name) names.set(id, name)
	}
	return names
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

export async function limitedSale(
	f: typeof fetch,
	id: number
): Promise<LimitedListing | undefined> {
	const result = await limitedListings(f)
	if (!result.ok) throw new Error(economyConnFailedMessage())
	return result.value.find(sale => sale.ID === id)
}

interface AssetStock {
	available: boolean
	market?: ResalePage
	owned: boolean
	sale?: LimitedListing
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

	const result = await resellers(f, source, user)
	if (!result.ok) return { ok: false }
	const market = result.value
	return {
		ok: true,
		value: {
			available: market.Sale.Available,
			market,
			owned: market.Copies.length > 0,
			sale: market.Sale,
			sold: BigInt(market.Sold),
		},
	}
}

export async function ownedAssets(
	f: typeof globalThis.fetch,
	userId: string
): Promise<ReturnValue<OwnedAssets>> {
	const items = await inventory(f, new User(userId))
	if (!items.ok) return items
	return { ok: true, value: ownedAssetsFromInventory(items.value) }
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
