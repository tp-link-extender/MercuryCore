import { autoApproveAssets } from "#lib/permissionLevels.ts"
import { dbQuery, dbQueryOne, txValue } from "#lib/server/db/query.ts"
import { Record, type RecordId } from "#lib/server/surreal.ts"
import accessQuery from "./places/access.surql"
import activityQuery from "./places/activity.surql"
import createQuery from "./places/create.surql"
import discardQuery from "./places/discard.surql"
import featureQuery from "./places/feature.surql"
import flagsQuery from "./places/flags.surql"
import fullQuery from "./places/full.surql"
import gamesQuery from "./places/games.surql"
import idSummaryQuery from "./places/idSummary.surql"
import networkQuery from "./places/network.surql"
import ownedPlacesQuery from "./places/owned.surql"
import pageQuery from "./places/page.surql"
import pendingThumbnailsQuery from "./places/pendingThumbnails.surql"
import pingServerQuery from "./places/pingServer.surql"
import privacyQuery from "./places/privacy.surql"
import privateTicketQuery from "./places/privateTicket.surql"
import productInfoQuery from "./places/productInfo.surql"
import publicationQuery from "./places/publication.surql"
import recommendedQuery from "./places/recommended.surql"
import reviewThumbnailQuery from "./places/reviewThumbnail.surql"
import serverTicketQuery from "./places/serverTicket.surql"
import settingsQuery from "./places/settings.surql"
import studioQuery from "./places/studio.surql"
import touchQuery from "./places/touch.surql"
import updateSettingsQuery from "./places/updateSettings.surql"
import type { ThumbnailPublication } from "./renders.ts"

export interface PlaceAccess {
	privateServer: boolean
	privateTicket: string
	runtimeTicket?: string
}

export interface StudioPlace extends PlacePreview {
	id: number
	name: string
}

/** Uses only the caller's Economy inventory. Private places belong in the owner's Studio gallery. */
export async function studioPlacesOf(ids: number[]): Promise<StudioPlace[]> {
	if (ids.length === 0) return []
	const [rows] = await dbQuery<StudioPlace[][]>(studioQuery, {
		ids: ids.map(id => Record("place", id)),
	})
	return rows
}

export interface OwnedPlace {
	clientVersion: number
	created: Date
	dislikeCount: number
	id: number
	likeCount: number
	mobileEnabled: boolean
	name: string
	playerCount: number
	privateServer: boolean
}

/** The editable fields and current server of a place. */
export interface PlaceSettings extends PlaceFlags {
	description: string | null
	gearsEnabled: boolean
	id: string
	maxPlayers: number
	name: string
	players: { username: string }[]
	serverPing: number
}

/** A place as its page shows it to the current user. */
export interface PlacePage extends PlaceSettings {
	created: Date
	dislikeCount: number
	dislikes: boolean
	featured: boolean
	likeCount: number
	likes: boolean
	updated: Date
}

/** A place as the game list shows it. */
export interface GamePlace {
	clientVersion: number
	id: number
	name: string
	playerCount: number
	rating: number | null
}

/**
 * Finds a place's name and whether it's private, which is all its URL needs.
 * @returns The place, or undefined if there is no such place.
 */
export function placeSummaryOf(
	id: number
): Promise<{ name: string; privateServer: boolean } | undefined> {
	return dbQueryOne(idSummaryQuery, { place: Record("place", id) })
}

export interface PlaceProductInfo {
	description: string | null
	name: string
	playing: boolean
	privateServer: boolean
}

/** Finds the place metadata needed by the client loading screen. */
export function placeProductInfoOf(
	id: number,
	viewer: RecordId<"user"> | null
): Promise<PlaceProductInfo | undefined> {
	return dbQueryOne<PlaceProductInfo>(productInfoQuery, {
		place: Record("place", id),
		viewer,
	})
}

export interface PlacePreview {
	customThumbnail?: boolean
	thumbnailVersion?: string
	thumbnailVisibility?: "Pending" | "Visible" | "Moderated"
}

export interface PlaceFlags extends PlacePreview {
	clientVersion: number
	iconVersion?: string
	joinsDisabled: boolean
	mobileEnabled: boolean
	privateServer: boolean
	privateTicket: string
}

/**
 * Finds the fields that decide whether a user may see a place, such as whether it's private.
 * @returns The fields, or undefined if there is no such place.
 */
export function placeFlagsOf(id: number): Promise<PlaceFlags | undefined> {
	return dbQueryOne<PlaceFlags>(flagsQuery, { place: Record("place", id) })
}

/**
 * Finds a place as a viewer may see it, with its players and likes.
 * @returns The place, or undefined if there is no such place.
 */
export function placePageOf(
	id: number,
	viewer: RecordId<"user">
): Promise<PlacePage | undefined> {
	return dbQueryOne<PlacePage>(pageQuery, {
		place: Record("place", id),
		user: viewer,
	})
}

interface PlaceActivity {
	friendCount: number
	friends: { username: string }[]
	minutes: number
	visits: number
}

export async function placeActivity(
	id: number,
	user: RecordId<"user">
): Promise<PlaceActivity> {
	// The same Monday boundary applies to every client and the server.
	const since = new Date()
	since.setUTCHours(0, 0, 0, 0)
	since.setUTCDate(since.getUTCDate() - ((since.getUTCDay() + 6) % 7))
	const [activity] = await dbQuery<[PlaceActivity]>(activityQuery, {
		place: Record("place", id),
		since,
		user,
	})
	return activity
}

export async function recommendedPlaces(id: number): Promise<GamePlace[]> {
	const [places] = await dbQuery<GamePlace[][]>(recommendedQuery, {
		place: Record("place", id),
	})
	return places
}

/** Whether a place has no slot for a user, who may be a moderator or already playing there. */
export async function placeFull(
	place: RecordId<"place">,
	user: RecordId<"user">
): Promise<boolean> {
	const [full] = await dbQuery<[boolean]>(fullQuery, { place, user })
	return full
}

/** Finds the settings of a place. */
export function placeSettingsOf(
	id: number
): Promise<PlaceSettings | undefined> {
	return dbQueryOne<PlaceSettings>(settingsQuery, {
		place: Record("place", id),
	})
}

export interface PlaceViewPublication extends ThumbnailPublication {
	previousIcon?: string
}

export async function updatePlaceView(
	id: number,
	name: string,
	description: string,
	uploader: SessionUser,
	{
		iconVersion,
		thumbnailVersion,
	}: { iconVersion?: string; thumbnailVersion?: string }
): Promise<PlaceViewPublication> {
	const result = await dbQuery<PlaceViewPublication[]>(updateSettingsQuery, {
		autoApprove: autoApproveAssets(uploader.permissionLevel),
		description,
		iconVersion,
		name,
		place: Record("place", id),
		thumbnailVersion,
		uploader: Record("user", uploader.id),
	})
	const publication = txValue(result)
	if (!publication) throw new Error("Missing place settings result")
	return publication
}

/** Sets the network settings of a place. Only the fields given are changed. */
export async function updatePlaceNetwork(
	id: number,
	network: {
		clientVersion: number
		gearsEnabled: boolean
		maxPlayers: number
		mobileEnabled?: boolean
	}
): Promise<void> {
	await dbQuery(networkQuery, { network, place: Record("place", id) })
}

export async function setPlacePrivacy(
	id: number,
	access: "everyone" | "link" | "closed"
): Promise<void> {
	await dbQuery(privacyQuery, {
		joinsDisabled: access === "closed",
		place: Record("place", id),
		privateServer: access !== "everyone",
	})
}

export async function touchPlace(
	id: number,
	version?: "2013" | "2016"
): Promise<void> {
	await dbQuery(touchQuery, {
		place: Record("place", id),
		version: version ? Number(version) : null,
	})
}

/** Makes a new link to a private place, so the old one stops working. */
export async function regeneratePrivateTicket(id: number): Promise<void> {
	await dbQuery(privateTicketQuery, { place: Record("place", id) })
}

/** Only the Orbiter can request a new launch. Previous credentials stop working immediately. */
export const issueRuntimeTicket = (
	id: number,
	launch: string | null
): Promise<string | undefined> =>
	dbQueryOne<string>(serverTicketQuery, {
		launch,
		place: Record("place", id),
	})

interface GameListing {
	featured: GamePlace[]
	places: GamePlace[]
	total: number
}

export async function gamesPage(
	page: number,
	ownedIds: number[],
	version: number | null,
	mobileOnly: boolean
): Promise<GameListing & { pages: number }> {
	const limit = 16
	const results = await dbQuery<GameListing[]>(gamesQuery, {
		limit,
		mobileOnly,
		offset: (page - 1) * limit,
		owned: ownedIds,
		version,
	})
	const listing = txValue(results)
	if (!listing) throw new Error("Missing games listing")
	return { ...listing, pages: Math.ceil(listing.total / limit) }
}

export async function setPlaceFeatured(
	id: number,
	featured: boolean,
	admin: string
): Promise<boolean> {
	const results = await dbQuery<boolean[]>(featureQuery, {
		admin: Record("user", admin),
		featured,
		note: `${featured ? "Feature" : "Unfeature"} place ${id}`,
		place: Record("place", id),
	})
	return txValue(results) === true
}

interface StudioPublication extends StudioPlace {
	deleted: boolean
	privateServer: boolean
	publicationHash: string
}

export const publicationOf = (
	publicationKey: string
): Promise<StudioPublication | undefined> =>
	dbQueryOne<StudioPublication>(publicationQuery, { publicationKey })

/** Reserve the ID privately so an unconfirmed purchase cannot appear in Games. */
export async function createPlaceRecord(place: {
	clientVersion: number
	description: string
	id: number
	maxPlayers: number
	name: string
	publicationKey?: string
	publicationHash?: string
}): Promise<void> {
	await dbQuery(createQuery, place)
}

export async function discardPlaceRecord(id: number): Promise<void> {
	await dbQuery(discardQuery, { place: Record("place", id) })
}

/**
 * Finds what decides who can download a place file.
 * @returns The access fields, or undefined if there is no such place.
 */
export function placeAccess(id: number): Promise<PlaceAccess | undefined> {
	return dbQueryOne<PlaceAccess>(accessQuery, { place: Record("place", id) })
}

/** Records that the gameserver with this ticket is still running. */
export async function pingServer(ticket: string): Promise<void> {
	await dbQuery(pingServerQuery, { ticket })
}

/**
 * Finds the places with these ids, with their players and likes.
 * @returns The places that exist.
 */
export async function ownedPlacesOf(
	ids: number[],
	isOwnProfile: boolean
): Promise<OwnedPlace[]> {
	const [rows] = await dbQuery<OwnedPlace[][]>(ownedPlacesQuery, {
		ids: ids.map(id => Record("place", id)),
		isOwnProfile,
	})
	return rows
}

export interface PendingThumbnail {
	id: number
	name: string
	uploader?: string
	version: string
}

export async function pendingThumbnails(
	page: number,
	limit: number
): Promise<{ thumbnails: PendingThumbnail[]; total: number }> {
	const [total, thumbnails] = await dbQuery<[number, PendingThumbnail[]]>(
		pendingThumbnailsQuery,
		{ limit, offset: (page - 1) * limit }
	)
	return { thumbnails, total }
}

export async function reviewThumbnail(
	id: number,
	version: string,
	approve: boolean,
	reviewer: string
): Promise<boolean> {
	const results = await dbQuery<boolean[]>(reviewThumbnailQuery, {
		approve,
		note: `${approve ? "Approve" : "Deny"} thumbnail ${version} for place ${id}`,
		place: Record("place", id),
		reviewer: Record("user", reviewer),
		version,
	})
	return txValue(results) === true
}
