import { authorise } from "#lib/server/auth.ts"
import { gamesPage } from "#lib/server/db/places.ts"
import pageQuery from "#lib/server/pageQuery.ts"
import { placeAvailability } from "#lib/server/placeLimit.ts"
import type { PageServerLoadEvent } from "./$types"

export async function load({ url, fetch: f, locals }: PageServerLoadEvent) {
	const { user } = await authorise(locals)
	const { page, checkPages } = pageQuery(url)

	const [{ places, pages }, { issue }] = await Promise.all([
		gamesPage(page),
		placeAvailability(f, user),
	])
	checkPages(pages)

	return { creationIssue: issue, pages, places }
}
