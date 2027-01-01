import { error } from "@sveltejs/kit"
import { inventory } from "economy/api"
import { Group as EconGroup, User as EconUser, Place } from "economy/types"
import { launcherPlatform } from "#lib/launcher.ts"
import { m } from "#lib/paraglide/messages.js"
import { authorise } from "#lib/server/auth.ts"
import config from "#lib/server/config.ts"
import { ownedGroupsOf } from "#lib/server/db/groups.ts"
import { ownedPlacesOf } from "#lib/server/db/places.ts"
import { userPageOf } from "#lib/server/db/social.ts"
import { economyConnFailedMessage } from "#lib/server/economy.ts"
import { inventoryRTV } from "#lib/server/rtv.ts"
import { Record } from "#lib/server/surreal.ts"
import type { PageServerLoadEvent } from "./$types"

import { defaults, parseLayout, setFeaturedGame } from "./profileLayout.ts"

export async function loadProfile(
	{
		fetch: f,
		locals,
		params,
		request,
		setHeaders,
	}: Pick<
		PageServerLoadEvent,
		"fetch" | "locals" | "params" | "request" | "setHeaders"
	>,
	accounts: boolean
) {
	const { user } = await authorise(locals, accounts ? 4 : undefined)
	const userExists = await userPageOf(
		params.username,
		Record("user", user.id),
		user.permissionLevel >= 3,
		accounts
	)
	if (!userExists) error(404, m.account_not_found())
	if (accounts || userExists.note)
		setHeaders({ "cache-control": "private, no-store" })

	const inv = await inventory(f, new EconUser(userExists.id))
	if (!inv.ok) error(500, economyConnFailedMessage())

	const owned = [...inv.value.One]
	const placeIds = owned.filter(i => i instanceof Place).map(i => i.ID)
	const groupIds = owned.filter(i => i instanceof EconGroup).map(i => i.ID)

	const [places, groupsOwned, rtv] = await Promise.all([
		ownedPlacesOf(placeIds, user.id === userExists.id),
		ownedGroupsOf(groupIds, user.permissionLevel >= 3),
		inventoryRTV(f, inv.value),
	])

	const { profileLayout, groups, bannerPlace, ...profile } = userExists
	let layout = parseLayout(profileLayout) ?? defaults()
	if (layout.featuredGame !== undefined) {
		const games = places.filter(place => !place.privateServer)
		if (user.id !== userExists.id && layout.hidden.includes("featuredGame"))
			layout = setFeaturedGame(layout)
		else if (!games.some(game => game.id === layout.featuredGame))
			layout = setFeaturedGame(layout, games[0]?.id ?? null)
	}
	const thumbnailCount = config.Images.DefaultPlaceThumbnails.length
	const uniqueGroups = new Map(
		[...groupsOwned, ...groups].map(group => [group.id, group])
	)
	return {
		...profile,
		bannerPlace:
			bannerPlace && placeIds.includes(bannerPlace.id)
				? {
						...bannerPlace,
						thumbnail: bannerPlace.id % thumbnailCount,
					}
				: undefined,
		groups: [...uniqueGroups.values()],
		launcher: launcherPlatform(request.headers.get("user-agent")),
		layout,
		orbiterURL: config.Orbiter.PublicURL,
		places: places.map(place =>
			Object.assign(place, { thumbnail: place.id % thumbnailCount })
		),
		restricted:
			profile.moderation?.type === "Ban" ||
			profile.moderation?.type === "Termination",
		rtv,
		scheme: config.LauncherURI,
	}
}
