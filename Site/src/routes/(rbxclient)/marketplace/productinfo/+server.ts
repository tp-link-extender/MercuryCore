import { Place as EconPlace } from "economy/types"
import { positiveInt } from "#lib/paramTests.ts"
import { placeProductInfoOf } from "#lib/server/db/places.ts"
import { economyConnFailed, itemOwner } from "#lib/server/economy.ts"
import { mobileReply } from "#lib/server/mobileSession.ts"
import { numericUserId } from "#lib/server/numericUserId.ts"
import { ratelimited, tooManyRequests } from "#lib/server/ratelimit.ts"
import { Record } from "#lib/server/surreal.ts"
import type { RequestEvent } from "./$types"

/** Returns the place and creator fields expected by MarketplaceService:GetProductInfo. */
export async function GET(event: RequestEvent): Promise<Response> {
	if (event.locals.moderated)
		return mobileReply({ message: "AccountNotApproved" }, 403)
	if (ratelimited("productInfo", event.getClientAddress, 60, 120))
		return mobileReply({ message: tooManyRequests }, 429)

	const id = positiveInt(event.url.searchParams.get("assetId"), 2147483647)
	if (!id) return mobileReply({ message: "Invalid asset ID" }, 400)

	try {
		return await productInfo(event, id)
	} catch (err) {
		console.error("Failed to load product info", err)
		return mobileReply({ message: "Internal Server Error" }, 500)
	}
}

async function productInfo(
	{ fetch: f, locals }: RequestEvent,
	id: number
): Promise<Response> {
	const viewer = locals.user ? Record("user", locals.user.id) : null
	const place = await placeProductInfoOf(id, viewer)
	if (!place || (place.privateServer && !viewer))
		return mobileReply({ message: "Place not found" }, 404)

	const owner = await itemOwner(f, new EconPlace(id))
	if (!owner.ok) return mobileReply({ message: economyConnFailed }, 503)
	if (
		place.privateServer &&
		!place.playing &&
		owner.value?.id !== locals.user?.id
	)
		return mobileReply({ message: "Place not found" }, 404)

	const creatorId = owner.value ? numericUserId(owner.value.id) : 0
	return mobileReply({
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
	})
}
