import { error } from "@sveltejs/kit"
import { readPlaceFileFormat } from "#lib/server/placeFile.ts"
import { ownedPlace } from "../ownedPlace.ts"
import type { RequestEvent } from "./$types"

export async function GET(event: RequestEvent): Promise<Response> {
	const { id, name } = await ownedPlace(event)
	const file = Bun.file(`../data/places/${id}`)
	if (!(await file.exists())) error(404, "Place file not found")
	if (!(await readPlaceFileFormat(file))) error(422, "Invalid place file")
	return new Response(file, {
		headers: {
			"cache-control": "private, no-store, no-transform",
			"content-length": String(file.size),
			"content-type": "application/octet-stream",
			"x-studio-place-name": encodeURIComponent(name),
		},
	})
}
