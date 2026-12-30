import { error } from "@sveltejs/kit"
import config from "#lib/server/config.ts"
import { imageResponse } from "#lib/server/imageResponse.ts"
import type { RequestEvent } from "./$types"

export function GET({ request, params }: RequestEvent): Response {
	const thumbnail = config.Images.DefaultPlaceThumbnails[Number(params.num)]
	if (!thumbnail) error(404)
	return imageResponse(request, Bun.file(`../Assets/${thumbnail}`), {
		maxAge: 300,
	})
}
