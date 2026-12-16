import { ownedPlace } from "#lib/server/ownership.ts"
import { encode } from "#lib/urlName.ts"
import clientVersions from "../../../../games/create/clientVersions"
import type { PageServerLoadEvent } from "./$types"

export async function load({ params }: PageServerLoadEvent) {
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
