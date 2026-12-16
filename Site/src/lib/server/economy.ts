import { ownersOne } from "economy/api"
import type { TransferWithID } from "economy/economy"
import {
	type CanOwnOne,
	Group,
	type Item,
	LimitedSource,
	type NumericItem,
	PackageSource,
	UnlimitedSource,
	User,
} from "economy/types"
import { isAssetLike, type OwnerData } from "#lib/economy.ts"
import { ownerRecordsOf, ownerUserOf } from "#lib/server/db/owners.ts"
import { Record } from "#lib/server/surreal.ts"

export const economyConnFailed = "Cannot connect to Economy service"

export type ReturnValue<T> = Promise<{ ok: true; value: T } | { ok: false }>
export type ReturnErr = { ok: true } | { ok: false; msg: string }

export type OwnedUser = BasicUser & { id: string }

const ownerUser = (id: string): Promise<OwnedUser | null> => ownerUserOf(id)

async function itemOwnerSeen(
	f: typeof globalThis.fetch,
	i: CanOwnOne,
	seen: Set<number>
): Promise<ReturnValue<OwnedUser | null>> {
	const owners = await ownersOne(f, i)
	if (!owners.ok) return { ok: false }

	const list = [...owners.value.set]

	// a user owner resolves directly; a package source owner means the item is nested inside a bundle
	const user = list.find(o => o instanceof User)
	if (user) return { ok: true, value: await ownerUser(user.ID) }

	const pkg = list.find(o => o instanceof PackageSource)
	if (pkg) {
		if (seen.has(pkg.ID)) return { ok: true, value: null }
		seen.add(pkg.ID)
		return itemOwnerSeen(f, pkg, seen)
	}

	return { ok: true, value: null }
}

/** Resolves the owning user of an item from the Economy service, or null if nobody owns it. */
export function itemOwner(
	f: typeof globalThis.fetch,
	i: CanOwnOne
): Promise<ReturnValue<OwnedUser | null>> {
	return itemOwnerSeen(f, i, new Set())
}

/**
 * Resolves an asset's owner from the source that issues it.
 * Packages use a package source; other assets normally use an unlimited source, with a limited-source fallback.
 */
export async function assetOwner(
	f: typeof globalThis.fetch,
	id: number,
	type: number
): Promise<ReturnValue<OwnedUser | null>> {
	if (type === 32) return itemOwner(f, new PackageSource(id))

	const unlimited = await itemOwner(f, new UnlimitedSource(id))
	if (!unlimited.ok) return unlimited
	if (unlimited.value) return unlimited

	return itemOwner(f, new LimitedSource(id))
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

	const assetIDs = new Set(
		parties.filter(isAssetLike).map(i => (i as NumericItem).ID)
	)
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
