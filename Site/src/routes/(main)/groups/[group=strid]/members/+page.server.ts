// The members page for a group.

import { error } from "@sveltejs/kit"
import { m } from "#lib/paraglide/messages.js"
import { authorise } from "#lib/server/auth.ts"
import { groupMembersOf } from "#lib/server/db/groups.ts"
import exclude from "#lib/server/exclude.ts"
import type { PageServerLoadEvent } from "./$types"

export async function load({ locals, params }: PageServerLoadEvent) {
	exclude("Groups")
	const { user } = await authorise(locals)
	const group = await groupMembersOf(params.group, user.permissionLevel >= 3)
	if (!group) error(404, m.social_not_found())
	return group
}
