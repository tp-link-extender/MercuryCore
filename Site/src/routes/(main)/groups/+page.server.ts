import { authorise } from "#lib/server/auth.ts"
import { groupsPage } from "#lib/server/db/groups.ts"
import exclude from "#lib/server/exclude.ts"
import pageQuery from "#lib/server/pageQuery.ts"
import type { PageServerLoadEvent } from "./$types"

export async function load({ locals, url }: PageServerLoadEvent) {
	exclude("Groups")
	const { user } = await authorise(locals)
	const { page, checkPages } = pageQuery(url)

	const { groups, pages } = await groupsPage(page, user.permissionLevel >= 3)
	checkPages(pages)

	return { groups, pages }
}
