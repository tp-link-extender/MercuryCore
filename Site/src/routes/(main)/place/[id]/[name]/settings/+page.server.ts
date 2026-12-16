import { error } from "@sveltejs/kit"
import { assetRegex } from "#lib/paramTests.ts"
import { ownedPlace } from "#lib/server/ownership.ts"
import { encode } from "#lib/urlName.ts"
import clientVersions from "../../../../games/create/clientVersions"
import type { PageServerLoadEvent } from "./$types"

export async function load({ params }: PageServerLoadEvent) {
	if (!assetRegex.test(params.id)) error(404, "Place not found")
	const { place } = await ownedPlace(
		params.id,
		"You do not have permission to view this page."
	)

	return {
		...place,
		clientVersions,
		slug: encode(place.name),
	}
}
