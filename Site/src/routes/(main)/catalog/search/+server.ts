import { error } from "@sveltejs/kit"
import { packageItems } from "economy/api"
import { UnlimitedAsset } from "economy/types"
import { searchAssets } from "#lib/server/db/search.ts"
import { economyConnFailed } from "#lib/server/economy.ts"
import type { RequestEvent } from "./$types"

// bundle contents are owned in the Economy service, so the ids to hide come from there
async function packageItemIds(f: typeof globalThis.fetch) {
	const items = await packageItems(f)
	if (!items.ok) error(500, economyConnFailed)

	return [...items.value.set]
		.filter(i => i instanceof UnlimitedAsset)
		.map(i => i.ID)
}

export async function GET({ fetch: f, url }: RequestEvent) {
	const query = url.searchParams.get("q")?.trim().slice(0, 100)
	if (!query) error(400, "Missing search query")

	return Response.json(await searchAssets(query, await packageItemIds(f)))
}
