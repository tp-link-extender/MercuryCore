import { authorise } from "#lib/server/auth.ts"
import {
	type Relation,
	type SocialPage,
	socialPageOf,
} from "#lib/server/db/social.ts"
import pageQuery from "#lib/server/pageQuery.ts"
import { Record } from "#lib/server/surreal.ts"
import type { PageServerLoadEvent } from "./$types"

interface UserList extends SocialPage {
	requestCount: number
	search: string
	tab: Relation | "requests"
}

export async function load({
	locals,
	parent,
	url,
}: PageServerLoadEvent): Promise<UserList> {
	const { user } = await authorise(locals)
	const userId = Record("user", user.id)
	const requested = url.searchParams.get("tab")
	const tab =
		requested === "following" ||
		requested === "followers" ||
		requested === "requests"
			? requested
			: "friends"
	const { page, checkPages } = pageQuery(url)
	const search =
		tab === "friends" ? (url.searchParams.get("q")?.trim() ?? "") : ""
	const [list, requestCount] = await Promise.all([
		socialPageOf(tab, userId, page, search, user.permissionLevel >= 3),
		tab === "requests"
			? undefined
			: parent().then(data => data.friendRequestCount),
	])
	checkPages(list.pages)
	return {
		...list,
		requestCount: requestCount ?? list.resultCount,
		search,
		tab,
	}
}
