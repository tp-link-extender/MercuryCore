import { error } from "@sveltejs/kit"
import { authorise } from "#lib/server/auth.ts"
import { imageResponse } from "#lib/server/imageResponse.ts"
import { bannerFile } from "#lib/server/profileBanner.ts"
import type { RequestEvent } from "./$types"

export async function GET({
	locals,
	url,
	request,
}: RequestEvent): Promise<Response> {
	const pending = url.searchParams.has("pending")
	if (pending) await authorise(locals, 3)
	else await authorise(locals)
	const id = url.searchParams.get("user")
	const version = url.searchParams.get("version")
	if (!id || !version) error(404)
	const file = await bannerFile(id, version, pending)
	if (!file) error(404)
	if (pending)
		return new Response(file, {
			headers: { "Cache-Control": "private, no-store" },
		})
	return imageResponse(request, file)
}
