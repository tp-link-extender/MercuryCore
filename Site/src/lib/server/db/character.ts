import { oneEquippable } from "#lib/character.ts"
import { dbQuery, dbQueryOne, txValue } from "#lib/server/db/query.ts"
import { withAssetIconVersions } from "#lib/server/images.ts"
import { Record, type RecordId } from "#lib/server/surreal.ts"
import type { BodyColours } from "./appearance.ts"
import appearanceQuery from "./character/appearance.surql"
import equipQuery from "./character/equip.surql"
import equipDataQuery from "./character/equipData.surql"
import previewQuery from "./character/preview.surql"
import unequipQuery from "./character/unequip.surql"
import unequipPackageQuery from "./character/unequipPackage.surql"
import wardrobeQuery from "./character/wardrobe.surql"
import wornQuery from "./character/worn.surql"

/** An inventory item, independent of the current appearance. */
export interface WardrobeAsset {
	fileVersion?: string
	iconVersion: string
	id: number
	name: string
	type: number
}

/** What equipping an asset checks before it's worn. */
export interface EquipData {
	id: number
	type: number
	visibility: string
}

/**
 * Lists the assets of these types the user can see, including ones they're wearing.
 * @param assets The assets to choose from, such as the ones the user owns.
 */
export async function wardrobeOf(args: {
	allowedTypes: readonly number[]
	assets: RecordId<"asset">[]
	user: RecordId<"user">
}): Promise<WardrobeAsset[]> {
	const [rows] = await dbQuery<Omit<WardrobeAsset, "iconVersion">[][]>(
		wardrobeQuery,
		args
	)
	return withAssetIconVersions(rows)
}

export interface PreviewAppearance {
	bodyColours: BodyColours
	worn: (Pick<WardrobeAsset, "id" | "type" | "fileVersion"> & {
		reviewToken?: string
	})[]
}

/** Read only the current outfit, without resolving thumbnails, inventory, or equipment history. */
export const previewAppearanceOf = (
	id: string
): Promise<PreviewAppearance | undefined> =>
	dbQueryOne<PreviewAppearance>(previewQuery, { user: Record("user", id) })

interface EquipTime {
	asset: number
	equipped: number
}

export async function equipmentOf(
	id: string
): Promise<{ worn: Set<number>; recent: Map<number, number> }> {
	const [wearing, recent] = await dbQuery<[EquipTime[], EquipTime[]]>(
		appearanceQuery,
		{ user: Record("user", id) }
	)
	const dates = new Map(recent.map(row => [row.asset, row.equipped]))
	for (const row of wearing)
		if (!dates.has(row.asset)) dates.set(row.asset, row.equipped)
	return { recent: dates, worn: new Set(wearing.map(row => row.asset)) }
}

/** Finds whether the user is wearing each of these assets. */
export async function wornStatesOf(
	ids: number[],
	user: RecordId<"user">
): Promise<{ id: number; worn: boolean }[]> {
	const [worn] = await dbQuery<{ id: number; worn: boolean }[][]>(wornQuery, {
		ids,
		user,
	})
	return worn
}

/** Finds what equipping an asset checks, such as its type and visibility. */
export function equipDataOf(id: number): Promise<EquipData | undefined> {
	return dbQueryOne<EquipData>(equipDataQuery, {
		asset: Record("asset", id),
	})
}

/** A package and an individual item use the same slot limits and history. */
export const equipAsset = async (args: {
	asset: RecordId<"asset">
	children: RecordId<"asset">[]
	user: RecordId<"user">
}): Promise<boolean> =>
	txValue(
		await dbQuery<boolean[]>(equipQuery, { ...args, oneEquippable })
	) === true

export async function unequipAsset(
	asset: RecordId<"asset">,
	user: RecordId<"user">
): Promise<void> {
	await dbQuery(unequipQuery, { asset, user })
}

export async function unequipPackage(args: {
	children: RecordId<"asset">[]
	user: RecordId<"user">
}): Promise<void> {
	await dbQuery(unequipPackageQuery, args)
}
