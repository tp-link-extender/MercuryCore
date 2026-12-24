import { error } from "@sveltejs/kit"
import { m } from "#lib/paraglide/messages.js"
import { assetVisibility } from "#lib/server/db/assets.ts"
import type { CommentType } from "#lib/server/db/comments.ts"
import exclude from "#lib/server/exclude.ts"

/**
 * Refuses a comment whose asset is hidden, or whose forum is switched off, so that it cannot be used to read or reply to something its own page no longer shows.
 * @param reviewer Whether the user can see hidden assets.
 */
export async function assertCommentPlace(
	[place, id]: CommentType,
	reviewer = false
): Promise<void> {
	if (place === "forum") exclude("Forum")
	if (place !== "asset" || reviewer) return
	if ((await assetVisibility(Number(id))) !== "Visible")
		error(404, m.server_comment_not_found())
}
