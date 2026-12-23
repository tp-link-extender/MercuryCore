import { error } from "@sveltejs/kit"
import { authorisePlaceDownload } from "#lib/server/placeDownload.ts"
import type { RequestEvent } from "./$types"

export async function GET(event: RequestEvent): Promise<Response> {
	const id = Number(event.params.id)
	await authorisePlaceDownload(id, event)

	const file = Bun.file(`../data/places/${id}`)
	if (!(await file.exists())) return error(404, "File not found")

	return new Response(file, {
		headers: { "Cache-Control": "private, no-store" },
	})
}
