import { error } from "@sveltejs/kit"
import { Group as EconGroup } from "economy/types"
import { m } from "#lib/paraglide/messages.js"
import { authorise } from "#lib/server/auth.ts"
import { groupOf } from "#lib/server/db/groups.ts"
import { economyConnFailedMessage, itemOwner } from "#lib/server/economy.ts"
import exclude from "#lib/server/exclude.ts"
import { Record } from "#lib/server/surreal.ts"
import type { PageServerLoadEvent } from "./$types"

export async function load({ fetch: f, locals, params }: PageServerLoadEvent) {
	exclude("Groups")
	const { user } = await authorise(locals)
	const group = await groupOf(
		params.group,
		Record("user", user.id),
		user.permissionLevel >= 3
	)
	if (!group) error(404, m.social_not_found())

	const owner = await itemOwner(f, new EconGroup(params.group))
	if (!owner.ok) error(500, economyConnFailedMessage())

	return { ...group, owner: owner.value?.banned ? null : owner.value }
}
