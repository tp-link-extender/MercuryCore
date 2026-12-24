import { error, type RequestEvent } from "@sveltejs/kit"
import { Place } from "economy/types"
import { assetRegex } from "#lib/paramTests.ts"
import { type StudioPlace, studioPlacesOf } from "#lib/server/db/places.ts"
import { economyConnFailedMessage, ownsItem } from "#lib/server/economy.ts"

export async function ownedPlace({
	locals,
	fetch: f,
	params,
}: RequestEvent<{ id: string }>): Promise<StudioPlace> {
	if (!locals.session || !locals.user || locals.moderated)
		error(403, "Forbidden")
	if (!assetRegex.test(params.id)) error(404, "Not Found")
	const id = Number(params.id)
	const owned = await ownsItem(f, locals.user.id, new Place(id))
	if (!owned.ok) error(503, economyConnFailedMessage())
	if (!owned.value) error(404, "Not Found")
	const [place] = await studioPlacesOf([id])
	if (!place) error(404, "Not Found")
	return place
}
