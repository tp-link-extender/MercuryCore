import { error } from "@sveltejs/kit"
import { Place as EconPlace, LimitedSource } from "economy/types"
import { supportsLimited } from "#lib/limited.ts"
import { m } from "#lib/paraglide/messages.js"
import { canManageLimiteds } from "#lib/permissionLevels.ts"
import { authorise } from "#lib/server/auth.ts"
import { type AssetCheck, assetCheckOf } from "#lib/server/db/catalog.ts"
import { type PlaceSettings, placeSettingsOf } from "#lib/server/db/places.ts"
import {
	assetListing,
	economyConnFailedMessage,
	ownsItem,
} from "#lib/server/economy.ts"
import { getRequestEvent } from "$app/server"

/** Catalog Managers can manage Limited sales without gaining permission to replace another creator's file or edit its details. */
export async function editableAsset(
	id: string | number,
	action: "view" | "details" | "sale" | "file"
): Promise<{
	asset: AssetCheck
	assetId: number
	canEdit: boolean
	canManageSale: boolean
	inPackage: boolean
	limited: boolean
	user: SessionUser
}> {
	const { fetch: f, locals } = getRequestEvent()
	const { user } = await authorise(locals)

	const assetId = Number(id)
	if (!Number.isSafeInteger(assetId)) error(404, m.asset_not_found())
	const asset = await assetCheckOf(assetId)
	if (!asset) error(404, m.server_not_found())

	const listing = await assetListing(f, assetId, asset.type)
	if (!listing.ok) error(500, economyConnFailedMessage())
	const { owner, source, inPackage } = listing.value
	const limited = source instanceof LimitedSource
	const canEdit = owner?.id === user.id || user.permissionLevel >= 4
	const canManageSale =
		limited &&
		supportsLimited(asset.type) &&
		canManageLimiteds(user.permissionLevel)
	if (!canEdit && !canManageSale)
		error(
			403,
			action === "view"
				? m.asset_view_forbidden()
				: m.asset_edit_forbidden()
		)
	if (
		(action === "file" && !canEdit) ||
		(action === "sale" && !canManageSale)
	)
		error(403, m.asset_edit_forbidden())
	if (asset.pendingSale && action !== "view")
		error(409, m.limited_save_pending())

	return { asset, assetId, canEdit, canManageSale, inPackage, limited, user }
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
