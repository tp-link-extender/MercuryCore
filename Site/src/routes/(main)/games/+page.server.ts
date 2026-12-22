import { authorise } from "#lib/server/auth.ts"
import { gamesPage } from "#lib/server/db/places.ts"
import pageQuery from "#lib/server/pageQuery.ts"
import type { PageServerLoadEvent } from "./$types"

export async function load({ url, locals }: PageServerLoadEvent) {
	await authorise(locals)
	const { page, checkPages } = pageQuery(url)

	const { places, pages } = await gamesPage(page)
	checkPages(pages)

	return { pages, places }
}
