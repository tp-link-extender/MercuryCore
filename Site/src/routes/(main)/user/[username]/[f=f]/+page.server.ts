// The friends, followers, and following pages for a user.

import { error } from "@sveltejs/kit"
import { m } from "#lib/paraglide/messages.js"
import { authorise } from "#lib/server/auth.ts"
import {
	type Relation,
	relationOf,
	userRecordOf,
} from "#lib/server/db/social.ts"
import type { PageServerLoadEvent } from "./$types"

const relations = new Set<string>(["followers", "following", "friends"])

// Checked against a list, as an object's own keys would also match inherited ones such as constructor
const isRelation = (type: string): type is Relation => relations.has(type)

export async function load({ locals, params }: PageServerLoadEvent) {
	const type = params.f
	if (!isRelation(type)) error(404, m.account_not_found())
	const { user: viewer } = await authorise(locals)
	const includeModerated = viewer.permissionLevel >= 3
	const user = await userRecordOf(params.username, includeModerated)
	if (!user) error(404, m.account_not_found())

	const { count, users } = await relationOf(type, user, { includeModerated })

	return {
		...params,
		count,
		f: type,
		users,
	}
}
