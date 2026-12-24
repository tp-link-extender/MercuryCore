import { placeInventory } from "economy/api"
import { User } from "economy/types"
import { authorise } from "#lib/server/auth.ts"
import { gamesPage } from "#lib/server/db/places.ts"
import pageQuery from "#lib/server/pageQuery.ts"
import type { PageServerLoadEvent } from "./$types"

export async function load({ fetch: f, url, locals }: PageServerLoadEvent) {
	const { user } = await authorise(locals)
	const { page, checkPages } = pageQuery(url)

	const inventory = await placeInventory(f, new User(user.id))
	const { places, pages } = await gamesPage(
		page,
		inventory.ok ? inventory.value.ids : []
	)
	checkPages(pages)

	return { pages, places }
}
