import { redirect } from "@sveltejs/kit"
import { activeModerationOf } from "#lib/server/db/moderation.ts"

/** Finds a user's active moderation, sending them home when they are not moderated. */
export async function getModeration(id: string) {
	const moderation = await activeModerationOf(id)
	if (!moderation) redirect(302, "/home")

	return moderation
}
