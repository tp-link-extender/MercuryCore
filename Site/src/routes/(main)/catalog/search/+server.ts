import { error } from "@sveltejs/kit"
import { assetSearch } from "#lib/assetSearch.ts"
import { authorise } from "#lib/server/auth.ts"
import { searchAssets } from "#lib/server/db/search.ts"
import { packageItemIds } from "#lib/server/packageItems.ts"
import { ratelimited, tooManyRequestsMessage } from "#lib/server/ratelimit.ts"
import type { RequestEvent } from "./$types"

export async function GET({
	fetch: f,
	getClientAddress,
	locals,
	url,
}: RequestEvent) {
	await authorise(locals)
	const query = assetSearch(url.searchParams)
	if (!query) error(400, "Missing search query")

	if (ratelimited("search", getClientAddress, 60, 30))
		error(429, tooManyRequestsMessage())

	const assets = await searchAssets(query, await packageItemIds(f))
	return Response.json(
		assets.map(({ id, name, price, iconVersion }) => ({
			iconVersion,
			id,
			name,
			price,
		}))
	)
}
