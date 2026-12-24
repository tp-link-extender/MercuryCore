import { error, invalid, redirect } from "@sveltejs/kit"
import { type } from "arktype"
import { m } from "#lib/paraglide/messages.js"
import { authorise } from "#lib/server/auth.ts"
import { createComment } from "#lib/server/db/comments.ts"
import { categoryIdOf } from "#lib/server/db/forums.ts"
import exclude from "#lib/server/exclude.ts"
import filter from "#lib/server/filter.ts"
import { ratelimitRemote } from "#lib/server/ratelimit.ts"
import { Record } from "#lib/server/surreal.ts"
import type { ClientForm } from "#lib/validate.ts"
import { form, getRequestEvent } from "$app/server"

const schema = type({
	// title: "1 <= string <= 50",
	content: "string <= 3000",
})

export const formData = form(schema, async ({ content }, issues) => {
	exclude("Forum")
	const { locals, url, getClientAddress } = getRequestEvent()
	const { user } = await authorise(locals)

	// const title = form.data.title.trim()
	// if (!title) return issues.title("Post must have a title")

	const unfiltered = content.trim()
	if (!unfiltered) invalid(issues.content(m.social_post_content_required()))

	const category = url.searchParams.get("category")
	if (!category) error(400, m.social_missing_category())

	const limit = ratelimitRemote(issues, "comment", getClientAddress, 5)
	if (limit) invalid(limit)

	const categoryId = await categoryIdOf(category)
	if (!categoryId) error(404, m.social_category_not_found())

	const newCommentId = await createComment({
		content: filter(unfiltered),
		type: ["forum", categoryId],
		user: Record("user", user.id),
	})

	redirect(302, `/comment/${newCommentId}`)
}) as ClientForm<typeof schema.infer>
