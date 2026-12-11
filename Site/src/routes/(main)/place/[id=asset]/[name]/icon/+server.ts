import { error } from "@sveltejs/kit"
import config from "#lib/server/config.ts"
import { find } from "#lib/server/db/records.ts"
import { imageResponse } from "#lib/server/imageResponse.ts"
import { placeIconPath } from "#lib/server/images.ts"
import type { RequestEvent } from "./$types"

const icons = config.Images.DefaultPlaceIcons

export async function GET({ params, request, url }: RequestEvent) {
	const id = Number(params.id)
	if (!(await find("place", id))) error(404, "Not Found")

	const file = Bun.file(placeIconPath(id))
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
