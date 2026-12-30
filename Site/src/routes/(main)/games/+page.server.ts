import { placeInventory } from "economy/api"
import { User } from "economy/types"
import { authorise } from "#lib/server/auth.ts"
import config from "#lib/server/config.ts"
import { type GamePlace, gamesPage } from "#lib/server/db/places.ts"
import { placeOwnerNames } from "#lib/server/economy.ts"
import pageQuery from "#lib/server/pageQuery.ts"
import type { PageServerLoad } from "./$types"

export const load = (async ({ fetch, url, locals }) => {
	const { user } = await authorise(locals)
	const { page, checkPages } = pageQuery(url)
	const platforms = url.searchParams.getAll("platform")
	const desktop = platforms.includes("desktop")
	const mobile = platforms.includes("mobile")
	const platform = desktop === mobile ? "" : mobile ? "mobile" : "desktop"
	const year = url.searchParams.get("version")
	const version =
		year === "2016" || (year === "2013" && platform !== "mobile")
			? year
			: ""

	const inventory = await placeInventory(fetch, new User(user.id))
	const owned = inventory.ok ? inventory.value.ids : []
	const { places, featured, total, pages } = await gamesPage(
		page,
		owned,
		platform === "mobile" ? 2016 : Number(version) || null
	)
	checkPages(pages)

	const mine = new Set(owned)
	const otherIds = new Set<number>()
	for (const place of [...places, ...featured])
		if (!mine.has(place.id)) otherIds.add(place.id)
	const owners = await placeOwnerNames(fetch, [...otherIds])
	const card = (
		place: GamePlace
	): GamePlace & { owner?: string; thumbnail: number } => ({
		...place,
		owner: mine.has(place.id) ? user.username : owners.get(place.id),
		thumbnail: place.id % config.Images.DefaultPlaceThumbnails.length,
	})

	return {
		featured: featured.map(card),
		pages,
		places: places.map(card),
		platform,
		total,
		version,
	}
}) satisfies PageServerLoad
