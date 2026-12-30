import { error } from "@sveltejs/kit"
import { Place as EconPlace } from "economy/types"
import { m } from "#lib/paraglide/messages.js"
import { authorise } from "#lib/server/auth.ts"
import { type AssetCheck, assetCheckOf } from "#lib/server/db/catalog.ts"
import { type PlaceSettings, placeSettingsOf } from "#lib/server/db/places.ts"
import {
	assetOwner,
	economyConnFailedMessage,
	ownsItem,
} from "#lib/server/economy.ts"
import { getRequestEvent } from "$app/server"

interface OwnershipOptions {
	/** Message shown when a non-owner below minLevel tries anyway. */
	forbidden: string
	/** Fallback permission level for non-owners. */
	minLevel: number
}

/** Loads an asset the signed-in user may act on: their own asset, or one above the given staff level. */
export async function editableAsset(
	id: string | number,
	{ forbidden, minLevel }: OwnershipOptions
): Promise<{
	asset: AssetCheck
	assetId: number
	user: SessionUser
}> {
	const { fetch: f, locals } = getRequestEvent()
	const { user } = await authorise(locals)

	const assetId = Number(id)
	const asset = await assetCheckOf(assetId)
	if (!asset) error(404, m.server_not_found())

	const owner = await assetOwner(f, assetId, asset.type)
	if (!owner.ok) error(500, economyConnFailedMessage())
	if (owner.value?.id !== user.id && user.permissionLevel < minLevel)
		error(403, forbidden)

	return { asset, assetId, user }
}

/** Loads a place the signed-in user may configure: their own place, or one above moderator level. Authorisation runs first, so logged-out requests cannot probe which place ids exist. */
export async function ownedPlace(
	id: string | number,
	forbidden: string
): Promise<{
	place: PlaceSettings
	placeId: number
	isOwner: boolean
	user: SessionUser
}> {
	const { fetch: f, locals } = getRequestEvent()
	const { user } = await authorise(locals)

	const placeId = Number(id)
	if (!Number.isSafeInteger(placeId)) error(404, m.server_place_not_found())
	const place = await placeSettingsOf(placeId)
	if (!place) error(404, m.server_place_not_found())

	const owns = await ownsItem(f, user.id, new EconPlace(placeId))
	if (!owns.ok) error(500, economyConnFailedMessage())
	if (!owns.value && user.permissionLevel < 4) error(403, forbidden)

	return { isOwner: owns.value, place, placeId, user }
}
