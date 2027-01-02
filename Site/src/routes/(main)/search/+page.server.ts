import { error } from "@sveltejs/kit"
import { m } from "#lib/paraglide/messages.js"
import { assetGridData, assetSales } from "#lib/server/assetBrowse.ts"
import { authorise } from "#lib/server/auth.ts"
import {
	searchAssets,
	searchGroups,
	searchPlaces,
	searchUsers,
} from "#lib/server/db/search.ts"
import { packageItemIds } from "#lib/server/packageItems.ts"
import { ratelimited, tooManyRequestsMessage } from "#lib/server/ratelimit.ts"
import type { PageServerLoadEvent } from "./$types"

export async function load({
	fetch: f,
	getClientAddress,
	locals,
	url,
}: PageServerLoadEvent) {
	// Search matching is fuzzy and scans the table, so an unbounded query would be a cheap way to make the database do a lot of work
	const query = (url.searchParams.get("q") || "")
		.trim()
		.slice(0, 100)
		.trimEnd()
	// Without a category, search users, the first category in the header dropdown, so the header form works without JavaScript
	const requested = url.searchParams.get("c")?.toLowerCase() || "users"
	// Catalog is the name the header dropdown shows for assets, so it is accepted as an alias
	const category = requested === "catalog" ? "assets" : requested
	// An empty search has nothing to look up, so it shows the page with no results rather than an error
	if (!query) return { category, query }

	// fuzzy scans are expensive, so repeat searches are limited per client
	if (ratelimited("search", getClientAddress, 60, 30))
		error(429, tooManyRequestsMessage())

	// TODO: make this full-text search because that would be much nicer
	switch (category) {
		case "users": {
			// convenient, but easy to abuse
			// const foundUser = await findWhere(
			// 	"user",
			// 	"username = $query",
			// 	param
			// )
			// if (foundUser) redirect(302, `/user/${query}`)

			const { user } = await authorise(locals)
			const users = await searchUsers(query, user.permissionLevel >= 3)
			return { category, query, users }
		}
		case "places": {
			const places = await searchPlaces(query)
			return { category, places, query }
		}
		case "assets":
		case "library": {
			const [packageItems, sales] = await Promise.all([
				packageItemIds(f),
				category === "assets" ? assetSales(f) : undefined,
			])
			const assets = await searchAssets(query, packageItems, category)
			const grid = await assetGridData(f, assets, sales)
			return { ...grid, category, query }
		}
		case "groups": {
			const { user } = await authorise(locals)
			const groups = await searchGroups(query, user.permissionLevel >= 3)
			return { category, groups, query }
		}
	}
	error(400, m.account_invalid_category())
}
