import { error } from "@sveltejs/kit"
import { m } from "#lib/paraglide/messages.js"
import { assetRegex } from "#lib/paramTests.ts"
import config from "#lib/server/config.ts"
import { ownedPlace } from "#lib/server/ownership.ts"
import { encode } from "#lib/urlName.ts"
import clientVersions from "../../../../games/create/clientVersions"
import type { PageServerLoadEvent } from "./$types"

export async function load({ params }: PageServerLoadEvent) {
	if (!assetRegex.test(params.id)) error(404, m.place_not_found())
	const { place, isOwner } = await ownedPlace(
		params.id,
		m.place_view_forbidden()
	)

	return {
		...place,
		clientVersions,
		isOwner,
		slug: encode(place.name),
		thumbnail:
			Number(params.id) % config.Images.DefaultPlaceThumbnails.length,
	}
}
