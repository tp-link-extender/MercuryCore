import { error } from "@sveltejs/kit"
import { m } from "#lib/paraglide/messages.js"
import { publishPlace } from "#lib/server/publishPlace.ts"
import { studioUpload, studioVersion } from "../../../publish/upload.ts"
import { ownedPlace } from "../ownedPlace.ts"
import type { RequestEvent } from "./$types"

export async function POST(event: RequestEvent): Promise<Response> {
	const { size } = studioUpload(event, false)
	const version = studioVersion(event.request)
	const { id, name } = await ownedPlace(event)
	const file = await event.request.blob()
	if (file.size !== size) error(400, m.client_incomplete_place_upload())
	if (!(await publishPlace(event.fetch, id, file, version)))
		error(422, m.client_invalid_place_file())
	return new Response(String(id), {
		headers: {
			"cache-control": "private, no-store",
			"x-studio-place-name": encodeURIComponent(name),
		},
	})
}
