import { error } from "@sveltejs/kit"
import { assetRegex } from "#lib/paramTests.ts"
import config from "#lib/server/config.ts"
import { imageResponse } from "#lib/server/imageResponse.ts"
import { placePreviewPath } from "#lib/server/images.ts"
import { findPlace } from "../../findPlace.ts"
import type { RequestEvent } from "./$types"

const thumbnails = config.Images.DefaultPlaceThumbnails

export async function GET({ params, request, url }: RequestEvent) {
	// checked here rather than in a route matcher, so a malformed id gets the same JSON 404 as a missing place
	if (!assetRegex.test(params.id)) error(404, "Not Found")
	const { place, placeId } = await findPlace(
		params.id,
		url.searchParams.get("privateServer") ?? ""
	)

	const num = Number(params.num)
	if (num < 0 || num >= thumbnails.length) error(404, "Not Found")

	const path = placePreviewPath(placeId, place)
	if (path && num === placeId % thumbnails.length) {
		const file = Bun.file(path, { type: "image/png" })
		if (await file.exists()) return imageResponse(request, file)
	}

	return imageResponse(request, Bun.file(`../Assets/${thumbnails[num]}`))
}
