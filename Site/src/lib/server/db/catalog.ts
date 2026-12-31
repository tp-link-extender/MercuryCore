import type { Comment } from "#lib/comment.ts"
import type { RenderType } from "#lib/renderTypes.ts"
import { dbQuery, dbQueryOne, txValue } from "#lib/server/db/query.ts"
import { withAssetIconVersions } from "#lib/server/images.ts"
import { Record, type RecordId } from "#lib/server/surreal.ts"
import assetRowsQuery from "./catalog/assetRows.surql"
import buyQuery from "./catalog/buy.surql"
import cancelSaleQuery from "./catalog/cancelSale.surql"
import checkQuery from "./catalog/check.surql"
import createAssetQuery from "./catalog/createAsset.surql"
import createPackageQuery from "./catalog/createPackage.surql"
import createSingleAssetQuery from "./catalog/createSingleAsset.surql"
import discardAssetQuery from "./catalog/discard.surql"
import findQuery from "./catalog/find.surql"
import iaidQuery from "./catalog/iaid.surql"
import iconQuery from "./catalog/icon.surql"
import libraryQuery from "./catalog/library.surql"
import listQuery from "./catalog/list.surql"
import modelPublicationQuery from "./catalog/modelPublication.surql"
import nameQuery from "./catalog/name.surql"
import pageQuery from "./catalog/page.surql"
import pendingQuery from "./catalog/pending.surql"
import purgeQuery from "./catalog/purge.surql"
import restoreVersionedReuploadQuery from "./catalog/restoreVersionedReupload.surql"
import reuploadQuery from "./catalog/reupload.surql"
import reuploadSavedQuery from "./catalog/reuploadSaved.surql"
import reuploadVersionedAssetQuery from "./catalog/reuploadVersionedAsset.surql"
import selectionPageQuery from "./catalog/selectionPage.surql"
import settingsQuery from "./catalog/settings.surql"
import stageSaleQuery from "./catalog/stageSale.surql"
import updateQuery from "./catalog/update.surql"
import setVisibilityQuery from "./catalog/visibility.surql"

/** An asset as the Catalog lists it. */
export interface CatalogAsset {
	fileVersion?: string
	forSale: boolean
	iconVersion: string
	id: number
	limited?: boolean
	name: string
	price: number
}

export interface AssetPage {
	comments: Comment[]
	description: string | null
	fileVersion?: string
	forSale: boolean
	id: number
	name: string
	originalPrice: number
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

export type AssetSort = "lowest" | "highest" | "recent"

interface CatalogFilters {
	closedIds?: number[]
	from: number
	limitedIds: number[] | null
	offsale: boolean
	packageItems: number[]
	page: number
	resalePrices?: { [id: string]: number }
	search: string
	sort: AssetSort
	to: number
	type: number
}

export interface CatalogPage {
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
	>(listQuery, { closedIds: [], resalePrices: {}, ...args, limit, offset })
	return {
		assets: await withAssetIconVersions(rows),
		offset,
		pages: Math.max(1, Math.ceil(resultCount / limit)),
		resultCount,
	}
}

export const libraryPageSize = 20

export async function libraryPage(
	ids: RecordId<"asset">[],
	type: number,
	page: number
): Promise<Pick<CatalogPage, "assets" | "pages">> {
	if (ids.length === 0) return { assets: [], pages: 1 }
	const limit = libraryPageSize
	const offset = (page - 1) * limit
	const [resultCount, rows] = await dbQuery<
		[number, Omit<CatalogAsset, "iconVersion">[]]
	>(libraryQuery, { ids, limit, offset, type })
	return {
		assets: await withAssetIconVersions(rows),
		pages: Math.max(1, Math.ceil(resultCount / limit)),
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

export interface AssetFind extends AssetForSale {
	fileVersion?: string
	reviewToken?: string
}

/** Finds the current listing and file metadata for delivery and rendering. */
export function assetFind(id: number): Promise<AssetFind | undefined> {
	return dbQueryOne<AssetFind>(findQuery, { asset: Record("asset", id) })
}

export interface AssetIcon {
	fileVersion?: string
	imageAssetId: number
	name: string
	type: number
	visibility: string
}

/** Finds what an asset's icon needs: its image asset, type, name and visibility. */
export function assetIconOf(id: number): Promise<AssetIcon | undefined> {
	return dbQueryOne<AssetIcon>(iconQuery, { asset: Record("asset", id) })
}

export interface PendingSale {
	deadline: number
	description: string
	editId: string
	enabled: boolean
	name: string
	price: number
	revision: number
}

export async function stageSale(
	id: number,
	pending: PendingSale
): Promise<boolean> {
	return (
		(await dbQueryOne<string>(stageSaleQuery, {
			asset: Record("asset", id),
			pending,
		})) === pending.editId
	)
}

export async function cancelSale(id: number, editId: string): Promise<void> {
	await dbQuery(cancelSaleQuery, { asset: Record("asset", id), editId })
}

export interface AssetCheck {
	fileVersion?: string
	imageAssetId: number | null
	name: string
	pendingSale?: PendingSale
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
 * @returns Whether the name or description changed, or "conflict" for an overlapping sale update.
 */
export async function updateAsset(args: {
	asset: RecordId<"asset">
	description: string
	editId?: string
	forSale: boolean | null
	name: string
	price: number
	review: boolean
}): Promise<boolean | "conflict"> {
	const results = await dbQuery(updateQuery, { editId: null, ...args })
	const result = txValue(results)
	return result === "conflict" ? result : result === true
}

/**
 * Stores a reuploaded file's visibility and records the upload in the audit log.
 * @returns Whether it was stored. False when the asset is gone, or is moderated and `allowModerated` is not set.
 */
export async function recordReupload(args: {
	allowModerated: boolean
	asset: RecordId<"asset">
	note: string
	user: RecordId<"user">
	visibility: string
}): Promise<boolean> {
	const results = await dbQuery(reuploadQuery, args)
	return txValue(results) === true
}

/**
 * Makes reviews of the previous files stale, and stops their renders, once a reupload has replaced them.
 * @param review Whether the new files need a review, which one of the previous files must not stand in for.
 */
export async function reuploadSaved(
	asset: RecordId<"asset">,
	review: boolean,
	renderType: RenderType | undefined
): Promise<void> {
	await dbQuery(reuploadSavedQuery, {
		asset,
		renderType: renderType ?? null,
		review,
	})
}

/** Audio, meshes, scripts and models, whose files are identified by their hash. */
type VersionedAssetType = 3 | 4 | 5 | 10

interface VersionedReupload {
	asset: RecordId<"asset">
	expectedVisibility: string
	note: string
	user: RecordId<"user">
	visibility: string
}

/** Commits a new version and its moderation state only if the asset is still the one that was checked. */
export async function recordVersionedReupload(
	args: VersionedReupload & {
		assetType: VersionedAssetType
		expectedName: string
		version: string
		expectedVersion?: string
	}
): Promise<boolean> {
	const results = await dbQuery(reuploadVersionedAssetQuery, {
		...args,
		expectedVersion: args.expectedVersion ?? null,
	})
	return txValue(results) === true
}

/** Restores the previous metadata when a staged replacement failed to publish. */
export async function restoreVersionedReupload(args: {
	asset: RecordId<"asset">
	assetType: VersionedAssetType
	expectedVersion: string
	expectedVisibility: string
	version?: string
	visibility: string
}): Promise<boolean> {
	const results = await dbQuery(restoreVersionedReuploadQuery, {
		...args,
		version: args.version ?? null,
	})
	return txValue(results) === true
}

export interface AssetRow extends Omit<AssetFind, "forSale" | "price"> {
	id: number
}

interface SelectionPage {
	models: AssetRow[]
	page: number
	pages: number
}

export async function selectionPage(
	ids: number[],
	requested: number
): Promise<SelectionPage> {
	if (ids.length === 0) return { models: [], page: 1, pages: 1 }
	const [page] = await dbQuery<[SelectionPage]>(selectionPageQuery, {
		ids: ids.map(id => Record("asset", id)),
		limit: 18,
		requested,
	})
	return page
}

export async function assetRowsOf(ids: number[]): Promise<AssetRow[]> {
	if (ids.length === 0) return []
	const [rows] = await dbQuery<AssetRow[][]>(assetRowsQuery, {
		ids: ids.map(id => Record("asset", id)),
	})
	return rows
}

/**
 * Creates an asset, and the image it's textured with where there is one.
 * @returns Whether the asset was stored.
 */
export async function createAsset(args: {
	assetType: number
	description?: string
	forSale?: boolean
	id: number
	imageAssetId?: number
	name: string
	price: number
	visibility: string
}): Promise<boolean> {
	const results = await dbQuery<boolean[]>(createAssetQuery, args)
	return txValue(results) === true
}

/** Deletes an asset which its creator was not charged for, and its image. */
export async function discardAsset(
	id: number,
	imageAssetId: number
): Promise<void> {
	await dbQuery(discardAssetQuery, {
		asset: Record("asset", id),
		imageAsset: Record("asset", imageAssetId),
	})
}

export interface AssetPublication {
	publicationHash: string
	publicationKey: string
}

interface ModelPublication {
	id: number
	publicationHash: string
	visibility: string
}

export const modelPublication = (
	publicationKey: string
): Promise<ModelPublication | undefined> =>
	dbQueryOne<ModelPublication>(modelPublicationQuery, { publicationKey })

interface SingleAsset {
	description?: string
	forSale?: boolean
	id: number
	name: string
	price: number
	publication?: AssetPublication
	visibility: string
}

/** Creates a single asset without a linked texture. */
async function createSingleAsset(
	args: SingleAsset & {
		assetType: number
		version?: string
	}
): Promise<boolean> {
	const { publication, ...asset } = args
	const results = await dbQuery<boolean[]>(createSingleAssetQuery, {
		...asset,
		publicationHash: publication?.publicationHash ?? null,
		publicationKey: publication?.publicationKey ?? null,
		version: args.version ?? null,
	})
	return txValue(results) === true
}

/** Creates a versioned asset with no linked texture. */
export const createVersionedAsset = (
	args: SingleAsset & {
		assetType: VersionedAssetType
		version: string
	}
): Promise<boolean> => createSingleAsset(args)

/** An asset waiting for approval, with the image it's textured with. */
export interface PendingAsset {
	fileVersion?: string
	id: number
	imageAsset?: { id: number; name: string }
	name: string
	reviewToken?: string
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

/**
 * Sets an asset's visibility, and its image asset's, logged by the moderator who did it.
 * @param args.expectedToken The token of the pending submission that was reviewed, or "none" when it has no token. Omit to act on an asset that has already been reviewed.
 * @returns Whether it was set. False when the asset is no longer in the state that was reviewed.
 */
export async function setAssetVisibility(args: {
	asset: RecordId<"asset">
	assetType: number
	expectedToken?: string
	note: string
	user: RecordId<"user">
	visibility: string
}): Promise<boolean> {
	const results = await dbQuery(setVisibilityQuery, {
		...args,
		expectedToken: args.expectedToken ?? null,
	})
	return txValue(results) === true
}

/** Deletes an asset and its image asset's records, which is logged by the moderator who did it. */
export async function purgeAsset(args: {
	asset: RecordId<"asset">
	imageAsset: RecordId<"asset">
	note: string
	user: RecordId<"user">
}): Promise<PurgedAvatar[]> {
	const result = await dbQuery<PurgedAvatar[][]>(purgeQuery, args)
	return txValue(result) ?? []
}

interface PurgedAvatar {
	account: string
	username: string
	version?: string
}

/**
 * Creates an asset as a staff member, visible at once.
 * @returns Whether the asset was stored.
 */
export const createStaffAsset = (
	args: Omit<SingleAsset, "visibility"> & { assetType: number }
): Promise<boolean> => createSingleAsset({ ...args, visibility: "Visible" })

/**
 * Creates a package and the records of everything inside it, visible at once.
 * @returns The last statement's result, which is true if the package was created.
 */
export async function createPackageRecords(args: {
	childRows: {
		description: { text: string }[]
		forSale: boolean
		id: number
		fileVersion?: string
		name: string
		price: number
		type: number
		visibility: string
	}[]
	description?: string
	forSale: boolean
	id: number
	name: string
	price: number
}): Promise<boolean> {
	const results = await dbQuery<boolean[]>(createPackageQuery, args)
	return txValue(results) === true
}
