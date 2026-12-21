import { error, type RequestEvent } from "@sveltejs/kit"
import {
	ratelimited,
	ratelimitKey,
	tooManyRequests,
} from "#lib/server/ratelimit.ts"

export function studioUpload(
	{ request, url, locals, getClientAddress }: RequestEvent,
	create: boolean
): { version: "2013" | "2016" | null; size: number; user: SessionUser } {
	const { user } = locals
	if (
		!locals.session ||
		!user ||
		locals.moderated ||
		request.headers.get("origin") !== url.origin
	)
		error(403, "Forbidden")
	const agent = request.headers.get("user-agent") ?? ""
	const agentYear = /\bMercuryStudio\/(2013|2016)\b/i.exec(agent)?.[1]
	const version =
		request.headers.get("x-mercury-studio-version") ?? agentYear ?? null
	if (agentYear && agentYear !== version)
		error(400, "Conflicting Studio versions")
	// Older clients send an unversioned Alt+P request for an existing place.
	if (
		version !== "2013" &&
		version !== "2016" &&
		(create || version !== null)
	)
		error(400, "Unsupported Studio version")
	const mime = request.headers.get("content-type")?.split(";", 1)[0]
	if (mime !== (create ? "multipart/form-data" : "application/octet-stream"))
		error(415, "Invalid upload type")
	const size = Number(request.headers.get("content-length"))
	if (!Number.isSafeInteger(size) || size <= 0)
		error(400, "Missing place data")
	if (size > 100e6 + (create ? 16384 : 0)) error(413, "Place exceeds 100 MB")
	if (
		ratelimited("placeUpload", getClientAddress, 3600, 60) ||
		ratelimitKey("placeUploadUser", user.id, 3600, 20)
	)
		error(429, tooManyRequests)
	return { version, size, user }
}
