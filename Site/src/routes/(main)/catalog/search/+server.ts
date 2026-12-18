import { error } from "@sveltejs/kit"
import { authorise } from "#lib/server/auth.ts"
import { searchAssets } from "#lib/server/db/search.ts"
import { packageItemIds } from "#lib/server/packageItems.ts"
import { ratelimited, tooManyRequests } from "#lib/server/ratelimit.ts"
import type { RequestEvent } from "./$types"

export async function GET({
	fetch: f,
	getClientAddress,
	locals,
	url,
}: RequestEvent) {
	await authorise(locals)
	const query = url.searchParams.get("q")?.trim().slice(0, 100)
	if (!query) error(400, "Missing search query")

	if (ratelimited("search", getClientAddress, 60, 30))
		error(429, tooManyRequests)

	return Response.json(await searchAssets(query, await packageItemIds(f)))
}
