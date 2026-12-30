import { error } from "@sveltejs/kit"
import { authorise } from "#lib/server/auth.ts"
import { outfitThumbnail } from "#lib/server/db/outfits.ts"
import type { RequestEvent } from "./$types"

export async function GET({
	locals,
	params,
	url,
}: RequestEvent): Promise<Response> {
	const { user } = await authorise(locals)
	const version = Number(url.searchParams.get("v"))
	if (!Number.isSafeInteger(version)) error(404)
	const thumbnail = await outfitThumbnail(user.id, params.id, version)
	if (!thumbnail) error(404)
	return new Response(Buffer.from(thumbnail, "base64"), {
		headers: {
			"Cache-Control": "private, max-age=300",
			"Content-Type": "image/webp",
		},
	})
}
