import { error } from "@sveltejs/kit"
import config from "#lib/server/config.ts"
import { find } from "#lib/server/db/records.ts"
import { imageResponse } from "#lib/server/imageResponse.ts"
import type { RequestEvent } from "./$types"

const thumbnails = config.Images.DefaultPlaceThumbnails

export async function GET({ params, request }: RequestEvent) {
	const id = Number(params.id)
	if (!(await find("place", id))) error(404, "Not Found")

	const num = Number(params.num)
	if (num < 0 || num >= thumbnails.length) error(404, "Not Found")

	return imageResponse(request, Bun.file(`../Assets/${thumbnails[num]}`), {
		maxAge: 300,
	})
}
