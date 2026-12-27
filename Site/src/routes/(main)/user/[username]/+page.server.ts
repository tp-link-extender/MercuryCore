import { error } from "@sveltejs/kit"
import { inventory } from "economy/api"
import { Group as EconGroup, User as EconUser, Place } from "economy/types"
import { m } from "#lib/paraglide/messages.js"
import { authorise } from "#lib/server/auth.ts"
import { ownedGroupsOf } from "#lib/server/db/groups.ts"
import { ownedPlacesOf } from "#lib/server/db/places.ts"
import { userPageOf } from "#lib/server/db/social.ts"
import { economyConnFailedMessage } from "#lib/server/economy.ts"
import { inventoryRTV } from "#lib/server/rtv.ts"
import { Record } from "#lib/server/surreal.ts"
import type { PageServerLoadEvent } from "./$types"

export async function load({ fetch: f, locals, params }: PageServerLoadEvent) {
	const { user } = await authorise(locals)
	const userExists = await userPageOf(
		params.username,
		Record("user", user.id),
		user.permissionLevel >= 3
	)
	if (!userExists) error(404, m.account_not_found())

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

	return { ...userExists, groupsOwned, places, rtv }
}
