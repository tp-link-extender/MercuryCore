import { authorise } from "#lib/server/auth.ts"
import type { PageServerLoadEvent } from "./$types"
import { getModeration } from "./getModeration.ts"

// Make sure a user has been moderated before loading the page.
// The moderation page itself must allow moderated users through, or they would be redirected back to it forever.
export async function load({ locals }: PageServerLoadEvent) {
	const { user } = await authorise(locals, undefined, true)
	return getModeration(user.id)
}
