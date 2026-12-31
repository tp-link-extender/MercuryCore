import { m } from "#lib/paraglide/messages.js"
import config from "#lib/server/config.ts"
import { iosDownload } from "#lib/server/iosDownload.ts"
import type { RequestHandler } from "./$types"

export const GET: RequestHandler = async () => {
	const location = await iosDownload(config.Domain)
	const headers = { "Cache-Control": "no-store" }
	if (!location)
		return new Response(m.download_ios_unavailable(), {
			headers,
			status: 503,
		})
	return new Response(null, {
		headers: { ...headers, location },
		status: 302,
	})
}
