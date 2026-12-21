import { error } from "@sveltejs/kit"
import { savePlaceUpload } from "#lib/server/placeFile.ts"
import {
	ratelimited,
	ratelimitKey,
	tooManyRequests,
} from "#lib/server/ratelimit.ts"
import { ownedPlace } from "../ownedPlace.ts"
import type { RequestEvent } from "./$types"

export async function POST(event: RequestEvent): Promise<Response> {
	const { request, url, locals, getClientAddress } = event
	if (!locals.user || request.headers.get("origin") !== url.origin)
		error(403, "Forbidden")
	if (request.headers.get("content-type") !== "application/octet-stream")
		error(415, "Expected a binary place upload")

	const size = Number(request.headers.get("content-length"))
	if (!Number.isSafeInteger(size) || size <= 0) error(400, "Missing place data")
	if (size > 100e6) error(413, "Place exceeds 100 MB")
	const { id } = await ownedPlace(event)
	if (
		ratelimited("placeUpload", getClientAddress, 3600, 60) ||
		ratelimitKey("placeUploadUser", locals.user.id, 3600, 20)
	)
		error(429, tooManyRequests)

	const file = await request.blob()
	if (file.size !== size) error(400, "Incomplete place upload")
	if (!(await savePlaceUpload(id, file))) error(422, "Invalid place file")
	return new Response(String(id), {
		headers: { "cache-control": "private, no-store" },
	})
}
