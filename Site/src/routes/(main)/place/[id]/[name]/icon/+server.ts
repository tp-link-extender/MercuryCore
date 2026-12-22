import { error } from "@sveltejs/kit"
import { assetRegex } from "#lib/paramTests.ts"
import config from "#lib/server/config.ts"
import { imageResponse } from "#lib/server/imageResponse.ts"
import { placeIconPath } from "#lib/server/images.ts"
import { findPlace } from "../findPlace.ts"
import type { RequestEvent } from "./$types"

const icons = config.Images.DefaultPlaceIcons

export async function GET({ params, request, url }: RequestEvent) {
	// checked here rather than in a route matcher, so a malformed id gets the same JSON 404 as a missing place
	if (!assetRegex.test(params.id)) error(404, "Not Found")
	const { placeId: id, place } = await findPlace(
		params.id,
		url.searchParams.get("privateServer") ?? ""
	)

	const file = Bun.file(placeIconPath(id, place.iconVersion))
	// Only an uploaded icon can be versioned. The default icons are the Site's own files, which can change without the URL changing
	if (await file.exists())
		return imageResponse(request, file, {
			immutable: url.searchParams.has("v"),
		})

	return imageResponse(
		request,
		Bun.file(`../Assets/${icons[id % icons.length]}`),
		{ maxAge: 300 }
	)
}
