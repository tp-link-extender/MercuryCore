import { error } from "@sveltejs/kit"
import {
	assetCreators,
	inventory,
	limitedListings,
	ownersOne,
	placeOwners,
} from "economy/api"
import { PackageSource, UnlimitedSource, User } from "economy/types"
import { isFreeListing } from "#lib/assetPrice.ts"
import { supportsLimited } from "#lib/limited.ts"
import { assetRegex } from "#lib/paramTests.ts"
import constantTimeEqual from "./constantTimeEqual.ts"
import type { AssetFind } from "./db/catalog.ts"
import { ownedAssetsFromInventory } from "./ownedAssets.ts"
import { studioProofSlot } from "./studioInsertion.ts"
import { hashToken } from "./token.ts"

const insertionTicket = (place: string, ticket: string): string =>
	hashToken(`insert:${place}:${ticket}`)

/** Distinguish InsertService requests from ordinary avatar and media downloads. */
export function insertionTemplate(
	template: string,
	place?: string,
	ticket?: string,
	studio = false
): string {
	// Studio 2013 rebuilds asset URLs containing an id parameter and discards the other fields, including the host ticket.
	if (place && ticket) {
		const credentials = `&place=${place}&insertTicket=${insertionTicket(place, ticket)}`
		return template.replace(
			/asset\?id=(%%?d)/g,
			`asset?mercuryInsert=$1&insert=1${credentials}`
		)
	}
	const slot = studio ? `&studioProof=${studioProofSlot}` : ""
	return template.replace(
		/asset\?id=%%?d/g,
		match => `${match}&insert=1${slot}`
	)
}

export function requestedAssetId(params: URLSearchParams): string | null {
	if (!params.has("mercuryInsert")) return params.get("id")
	if (
		params.has("id") ||
		params.getAll("mercuryInsert").length !== 1 ||
		params.get("insert") !== "1" ||
		!params.has("insertTicket") ||
		!params.has("place")
	)
		return null
	return params.get("mercuryInsert")
}

export const isInsertionRequest = (
	type: number,
	params: URLSearchParams
): boolean => type === 5 || type === 10 || params.has("insert")

type Listing = Pick<AssetFind, "forSale" | "price" | "type">

async function isPublicInsertion(
	f: typeof fetch,
	id: number,
	asset: Listing
): Promise<boolean> {
	if (!isFreeListing(asset)) return false

	// Some older package contents were listed separately at zero despite only being sold in a bundle.
	const owners = await ownersOne(f, new UnlimitedSource(id))
	if (!owners.ok) error(503)
	for (const owner of owners.value.set)
		if (owner instanceof PackageSource) return false
	if (owners.value.set.size || !supportsLimited(asset.type)) return true

	// Limiteds retain their original listing when the free stock runs out.
	const listings = await limitedListings(f)
	if (!listings.ok) error(503)
	const sale = listings.value.find(item => item.ID === id)
	return !sale || sale.Available
}

export async function canInsertAsset(
	f: typeof fetch,
	id: number,
	asset: Listing,
	params: URLSearchParams,
	sessionUser: string | undefined,
	runtimeTicket: (place: number) => Promise<string | undefined>,
	studioUser?: (proof: string) => Promise<string | undefined>
): Promise<boolean> {
	if (await isPublicInsertion(f, id, asset)) return true
	// A replicated request must never borrow the server's Studio session or place ticket.
	if (params.get("clientinsert") === "1") return false

	let userId = sessionUser
	const place = params.get("place")
	if (params.has("insertTicket")) {
		if (!place || !assetRegex.test(place)) return false
		const ticket = await runtimeTicket(Number(place))
		if (
			!ticket ||
			!constantTimeEqual(
				params.get("insertTicket"),
				insertionTicket(place, ticket)
			)
		)
			return false
		const owners = await placeOwners(f, [Number(place)])
		if (!owners.ok) error(503)
		userId = owners.value[Number(place)]
	} else if (params.has("studioProof")) {
		// Studio 2013 must never fall back to a different account in WinINet.
		const proof = params.get("studioProof")
		if (params.get("insert") !== "1" || !proof || proof === studioProofSlot)
			return false
		userId = await studioUser?.(proof)
	}
	if (!userId) return false

	const creators = await assetCreators(f, [id])
	if (!creators.ok) error(503)
	if (creators.value[id] === userId) return true
	const items = await inventory(f, new User(userId))
	if (!items.ok) error(503)
	return ownedAssetsFromInventory(items.value).ids.has(id)
}
