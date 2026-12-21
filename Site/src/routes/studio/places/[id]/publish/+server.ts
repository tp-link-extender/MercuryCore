import { error } from "@sveltejs/kit"
import { updatePlaceNetwork } from "#lib/server/db/places.ts"
import { closeAfterPlaceUpdate } from "#lib/server/orbiter.ts"
import { savePlaceUpload } from "#lib/server/placeFile.ts"
import { studioUpload } from "../../../publish/upload.ts"
import { ownedPlace } from "../ownedPlace.ts"
import type { RequestEvent } from "./$types"

export async function POST(event: RequestEvent): Promise<Response> {
	const { version, size } = studioUpload(event, false)
	const { id, name } = await ownedPlace(event)
	const file = await event.request.blob()
	if (file.size !== size) error(400, "Incomplete place upload")
	const updateVersion = version
		? () => updatePlaceNetwork(id, { clientVersion: Number(version) })
		: undefined
	if (!(await savePlaceUpload(id, file, undefined, updateVersion)))
		error(422, "Invalid place file")
	await closeAfterPlaceUpdate(event.fetch, id)
	return new Response(String(id), {
		headers: {
			"cache-control": "private, no-store",
			"x-studio-place-name": encodeURIComponent(name),
		},
	})
}
