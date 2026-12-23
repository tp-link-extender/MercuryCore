import { error } from "@sveltejs/kit"
import { type } from "arktype"
import { authorise } from "#lib/server/auth.ts"
import { likeThing } from "#lib/server/db/likes.ts"
import { findWhere } from "#lib/server/db/records.ts"
import { Record } from "#lib/server/surreal.ts"
import { form, getRequestEvent } from "$app/server"

const schema = type({
	action: type.enumerated("like", "unlike", "dislike", "undislike"),
	id: "string",
})

export const likeForm = form(schema, async ({ id, action }) => {
	const { locals } = getRequestEvent()
	const { user } = await authorise(locals)

	// hidden comments (moderated or deleted) can't be voted on
	const visible = await findWhere(
		"comment",
		"id = $comment AND visibility = 'Visible'",
		{ comment: Record("comment", id) }
	)
	if (!visible) error(404, "Comment not found")

	await likeThing(Record("user", user.id), Record("comment", id), action)
})
