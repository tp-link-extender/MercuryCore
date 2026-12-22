import type { Comment } from "#lib/comment.ts"
import { dbQuery, dbQueryOne, txValue } from "#lib/server/db/query.ts"
import { withAssetIconVersions } from "#lib/server/images.ts"
import { Record, type RecordId } from "#lib/server/surreal.ts"
import buyQuery from "./catalog/buy.surql"
import checkQuery from "./catalog/check.surql"
import createAssetQuery from "./catalog/createAsset.surql"
import createPackageQuery from "./catalog/createPackage.surql"
import createStaffQuery from "./catalog/createStaff.surql"
import findQuery from "./catalog/find.surql"
import iaidQuery from "./catalog/iaid.surql"
import iconQuery from "./catalog/icon.surql"
import listQuery from "./catalog/list.surql"
import nameQuery from "./catalog/name.surql"
import packageItemsQuery from "./catalog/packageItems.surql"
import pageQuery from "./catalog/page.surql"
import pendingQuery from "./catalog/pending.surql"
import purgeQuery from "./catalog/purge.surql"
import reuploadQuery from "./catalog/reupload.surql"
import settingsQuery from "./catalog/settings.surql"
import updateQuery from "./catalog/update.surql"
import setVisibilityQuery from "./catalog/visibility.surql"

/** An asset as the Catalog lists it. */
export interface CatalogAsset {
	forSale: boolean
	iconVersion: string
	id: number
	name: string
	price: number
}

export interface AssetPage {
	comments: Comment[]
	description: string | null
	forSale: boolean
	id: number
	name: string
	price: number
	type: number
	visibility: string
}

export interface AssetSettings {
	description: string | null
	forSale: boolean
	id: string
	imageAssetId: number | null
	name: string
	price: number
	type: number
	visibility: string
}

interface CatalogFilters {
	descending: boolean
	from: number
	limitedIds: number[] | null
	offsale: boolean
	packageItems: number[]
	page: number
	search: string
	to: number
	type: number
}

interface CatalogPage {
	assets: CatalogAsset[]
	offset: number
	pages: number
	resultCount: number
}

export async function catalogPage(args: CatalogFilters): Promise<CatalogPage> {
	const limit = 20
	const offset = (args.page - 1) * limit
	const [, resultCount, rows] = await dbQuery<
		[unknown, number, Omit<CatalogAsset, "iconVersion">[]]
	>(listQuery, { ...args, limit, offset })
	return {
		assets: await withAssetIconVersions(rows),
		offset,
		pages: Math.max(1, Math.ceil(resultCount / limit)),
		resultCount,
	}
}

/**
 * Finds the name of an asset.
 */
export function assetNameOf(id: number): Promise<{ name: string } | undefined> {
	return dbQueryOne(nameQuery, { asset: Record("asset", id) })
}

/**
 * Finds an asset as its page shows it, with its comments.
 * @returns The asset, or undefined if there is no such asset.
 */
export function assetPageOf(
	id: number,
	viewer: RecordId<"user">
): Promise<AssetPage | undefined> {
	return dbQueryOne<AssetPage>(pageQuery, {
		asset: Record("asset", id),
		user: viewer,
	})
}

export interface AssetForSale {
	forSale: boolean
	name: string
	price: number
	type: number
	visibility: string
}

/** Finds what buying an asset needs to check, such as its price and whether it's for sale. */
export function assetForSale(id: number): Promise<AssetForSale | undefined> {
	return dbQueryOne<AssetForSale>(buyQuery, { asset: Record("asset", id) })
}

export interface AssetFind {
	name: string
	type: number
	visibility: string
}

/** Finds the name, type and visibility of an asset, which rerendering needs. */
export function assetFind(id: number): Promise<AssetFind | undefined> {
	return dbQueryOne<AssetFind>(findQuery, { asset: Record("asset", id) })
}

export interface AssetIcon {
	imageAssetId: number
	name: string
	type: number
	visibility: string
}

/** Finds what an asset's icon needs: its image asset, type, name and visibility. */
export function assetIconOf(id: number): Promise<AssetIcon | undefined> {
	return dbQueryOne<AssetIcon>(iconQuery, { asset: Record("asset", id) })
}

export interface AssetCheck {
	imageAssetId: number | null
	name: string
	type: number
	visibility: string
}

/** Finds what the settings forms check before changing an asset. */
export function assetCheckOf(id: number): Promise<AssetCheck | undefined> {
	return dbQueryOne<AssetCheck>(checkQuery, { asset: Record("asset", id) })
}

/** Finds the fields the settings page edits. */
export function assetSettingsOf(
	id: number
): Promise<AssetSettings | undefined> {
	return dbQueryOne<AssetSettings>(settingsQuery, {
		asset: Record("asset", id),
	})
}

/**
 * Updates an asset's details, sending a changed name or description back to review unless staff made the change.
 * @returns Whether the name or description changed.
 */
export async function updateAsset(args: {
	asset: RecordId<"asset">
	description: string
	forSale: boolean
	name: string
	price: number
	review: boolean
}): Promise<boolean> {
	const results = await dbQuery(updateQuery, args)
	return txValue(results) === true
}

/** Stores a reuploaded file's visibility and records the upload in the audit log. */
export async function recordReupload(args: {
	asset: RecordId<"asset">
	note: string
	user: RecordId<"user">
	visibility: string
}): Promise<void> {
	await dbQuery(reuploadQuery, args)
}

/** The database details of an item inside a package. */
export interface PackageRow {
	id: number
	name: string
	type: number
	visibility: string
}

/**
 * Finds the database details of a package's contents, given their ids from the Economy service.
 * Ownership isn't read here, as the Economy service knows it.
 */
export async function packageRowsOf(
	ids: RecordId<"asset">[]
): Promise<PackageRow[]> {
	const [rows] = await dbQuery<PackageRow[][]>(packageItemsQuery, { ids })
	return rows
}

/**
 * Creates an asset, and the image it's textured with where there is one.
 * @returns Whether the asset was stored.
 */
export async function createAsset(args: {
	assetType: number
	description?: string
	id: number
	imageAssetId?: number
	name: string
	price: number
	visibility: string
}): Promise<boolean> {
	const results = await dbQuery<boolean[]>(createAssetQuery, args)
	return txValue(results) === true
}

/** An asset waiting for approval, with the image it's textured with. */
export interface PendingAsset {
	id: number
	imageAsset?: { id: number; name: string }
	name: string
	type: number
}

/** Lists the assets waiting for approval. */
export async function pendingAssets(
	page: number,
	limit: number
): Promise<{ assets: PendingAsset[]; total: number }> {
	const [total, assets] = await dbQuery<[number, PendingAsset[]]>(
		pendingQuery,
		{
			limit,
			offset: (page - 1) * limit,
		}
	)
	return { assets, total }
}

/** Finds the id of an asset's image asset, which is only set for items with textures. */
export async function imageAssetIdOf(id: number): Promise<number | undefined> {
	const asset = await dbQueryOne<{ iaid: number }>(iaidQuery, {
		asset: Record("asset", id),
	})
	return asset?.iaid
}

/** Sets an asset's visibility, and its image asset's, logged by the moderator who did it. */
export async function setAssetVisibility(args: {
	asset: RecordId<"asset">
	note: string
	user: RecordId<"user">
	visibility: string
}): Promise<void> {
	await dbQuery(setVisibilityQuery, args)
}

/** Deletes an asset and its image asset's records, which is logged by the moderator who did it. */
export async function purgeAsset(args: {
	asset: RecordId<"asset">
	imageAsset: RecordId<"asset">
	note: string
	user: RecordId<"user">
}): Promise<void> {
	await dbQuery(purgeQuery, args)
}

/**
 * Creates an asset as a staff member, visible at once.
 * @returns Whether the asset was stored.
 */
export async function createStaffAsset(args: {
	assetType: number
	description?: string
	id: number
	name: string
	price: number
}): Promise<boolean> {
	const results = await dbQuery<boolean[]>(createStaffQuery, args)
	return txValue(results) === true
}

/**
 * Creates a package and the records of everything inside it, visible at once.
 * @returns The last statement's result, which is true if the package was created.
 */
export async function createPackageRecords(args: {
	childRows: {
		description: { text: string }[]
		forSale: boolean
		id: number
		name: string
		price: number
		type: number
		visibility: string
	}[]
	description?: string
	id: number
	name: string
	price: number
}): Promise<boolean> {
	const results = await dbQuery<boolean[]>(createPackageQuery, args)
	return txValue(results) === true
}
