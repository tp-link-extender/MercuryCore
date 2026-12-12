import type { Comment } from "#lib/comment.ts"
import { dbQuery, dbQueryOne } from "#lib/server/db/query.ts"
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

/** An asset as the catalog lists it. */
export interface CatalogAsset {
	iconVersion: string
	id: number
	name: string
	price: number
}

export interface AssetPage {
	comments: Comment[]
	description: string | null
	forSale: boolean
	id: string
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

/**
 * Lists a page of the catalog, for one asset type or all of them, leaving out package contents.
 * @param packageItems The ids of assets inside packages, which are sold as bundles and not listed separately. Left out by the Assets tab, where the list is already filtered by type.
 * @returns The assets on the page, and how many pages there are.
 */
export async function catalogPage(args: {
	packageItems?: number[]
	page: number
	type?: number
}): Promise<{ assets: CatalogAsset[]; pages: number }> {
	const [rows, pages] = await dbQuery<
		[Omit<CatalogAsset, "iconVersion">[], number]
	>(listQuery, args)
	return { assets: await withAssetIconVersions(rows), pages }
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
	// The last result is COMMIT's, so the changed flag is the one before it
	return results.at(-2) === true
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
	// The last result is COMMIT's, so the stored flag is the one before it
	return results.at(-2) === true
}

/** An asset waiting for approval, with the image it's textured with. */
export interface PendingAsset {
	id: number
	imageAsset?: { id: number; name: string }
	name: string
	type: number
}

/** Lists the assets waiting for approval. */
export async function pendingAssets(): Promise<PendingAsset[]> {
	const [assets] = await dbQuery<PendingAsset[][]>(pendingQuery)
	return assets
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
	// The last result is COMMIT's, so the stored flag is the one before it
	return results.at(-2) === true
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
	// The last result is COMMIT's, so the stored flag is the one before it
	return results.at(-2) === true
}
