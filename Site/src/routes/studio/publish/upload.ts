import { error, type RequestEvent } from "@sveltejs/kit"
import { m } from "#lib/paraglide/messages.js"
import {
	ratelimited,
	ratelimitKey,
	tooManyRequestsMessage,
} from "#lib/server/ratelimit.ts"

export function studioVersion(request: Request): "2013" | "2016" {
	const agent = request.headers.get("user-agent") ?? ""
	const agentYear = /\bMercuryStudio\/(2013|2016)\b/i.exec(agent)?.[1]
	const version =
		request.headers.get("x-mercury-studio-version") ?? agentYear ?? null
	if (agentYear && agentYear !== version)
		error(400, m.client_conflicting_studio_versions())
	if (version !== "2013" && version !== "2016")
		error(400, m.client_unsupported_studio_version())
	return version
}

export function studioUpload(
	{ request, url, locals, getClientAddress }: RequestEvent,
	create: boolean
): { size: number; user: SessionUser } {
	const { user } = locals
	if (
		!locals.session ||
		!user ||
		locals.moderated ||
		request.headers.get("origin") !== url.origin
	)
		error(403, "Forbidden")
	const mime = request.headers.get("content-type")?.split(";", 1)[0]
	if (mime !== (create ? "multipart/form-data" : "application/octet-stream"))
		error(415, m.client_invalid_upload_type())
	const size = Number(request.headers.get("content-length"))
	if (!Number.isSafeInteger(size) || size <= 0)
		error(400, m.client_missing_place_data())
	if (size > 100e6 + (create ? 16384 : 0))
		error(413, m.client_place_too_large())
	if (
		ratelimited("placeUpload", getClientAddress, 3600, 60) ||
		ratelimitKey("placeUploadUser", user.id, 3600, 20)
	)
		error(429, tooManyRequestsMessage())
	return { size, user }
}
