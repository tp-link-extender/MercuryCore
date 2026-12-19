import { error } from "@sveltejs/kit"
import { Place as EconPlace } from "economy/types"
import { intRegex } from "#lib/paramTests.ts"
import { placeProductInfoOf } from "#lib/server/db/places.ts"
import { economyConnFailed, itemOwner } from "#lib/server/economy.ts"
import { numericUserId } from "#lib/server/numericUserId.ts"
import { Record } from "#lib/server/surreal.ts"
import type { RequestEvent } from "./$types"

/** Returns the place and creator fields expected by MarketplaceService:GetProductInfo. */
export async function GET({
	fetch: f,
	locals,
	url,
}: RequestEvent): Promise<Response> {
	const assetId = url.searchParams.get("assetId")
	const id = Number(assetId)
	if (
		!assetId ||
		!intRegex.test(assetId) ||
		!Number.isSafeInteger(id) ||
		id < 1 ||
		id > 2147483647
	)
		error(400, "Invalid asset ID")

	const viewer = locals.user ? Record("user", locals.user.id) : null
	const place = await placeProductInfoOf(id, viewer)
	if (!place || (place.privateServer && !viewer))
		error(404, "Place not found")

	const owner = await itemOwner(f, new EconPlace(id))
	if (!owner.ok) error(503, economyConnFailed)
	if (
		place.privateServer &&
		!place.playing &&
		owner.value?.id !== locals.user?.id
	)
		error(404, "Place not found")

	const creatorId = owner.value ? numericUserId(owner.value.id) : 0
	return Response.json(
		{
			AssetId: id,
			AssetTypeId: 9,
			Creator: {
				CreatorTargetId: creatorId,
				CreatorType: "User",
				Id: creatorId,
				Name: owner.value?.username ?? "",
			},
			Description: place.description ?? "",
			Name: place.name,
		},
		{ headers: { "Cache-Control": "no-store" } }
	)
}
