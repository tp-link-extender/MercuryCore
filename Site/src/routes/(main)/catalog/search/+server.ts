import { error } from "@sveltejs/kit"
import { authorise } from "#lib/server/auth.ts"
import { searchAssets } from "#lib/server/db/search.ts"
import { packageItemIds } from "#lib/server/packageItems.ts"
import type { RequestEvent } from "./$types"

export async function GET({ fetch: f, locals, url }: RequestEvent) {
	await authorise(locals)
	const query = url.searchParams.get("q")?.trim().slice(0, 100)
	if (!query) error(400, "Missing search query")

	return Response.json(await searchAssets(query, await packageItemIds(f)))
}
