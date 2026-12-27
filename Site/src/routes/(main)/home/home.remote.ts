import { invalid } from "@sveltejs/kit"
import { type } from "arktype"
import { m } from "#lib/paraglide/messages.js"
import { authorise } from "#lib/server/auth.ts"
import { createComment } from "#lib/server/db/comments.ts"
import { activityOf } from "#lib/server/db/feed.ts"
import filter from "#lib/server/filter.ts"
import { ratelimitRemote } from "#lib/server/ratelimit.ts"
import { Record } from "#lib/server/surreal.ts"
import type { ClientForm } from "#lib/validate.ts"
import { form, getRequestEvent, query } from "$app/server"

export const getActivity = query(
	type({ after: "1 <= string <= 100", oldest: "boolean" }),
	async ({ after, oldest }) => {
		const { user } = await authorise(getRequestEvent().locals)
		return activityOf(
			Record("user", user.id),
			oldest,
			Record("comment", after)
		)
	}
)

const schema = type({
	status: "1 <= string <= 1000",
})

export const formData: ClientForm<typeof schema.infer> = form(
	schema,
	async ({ status }, issues) => {
		const { locals, getClientAddress } = getRequestEvent()
		const { user } = await authorise(locals)

		const unfiltered = status.trim()
		if (!unfiltered) invalid(issues.status(m.account_status_empty()))

		const limit = ratelimitRemote(issues, "comment", getClientAddress, 5)
		if (limit) invalid(limit)

		await createComment({
			content: filter(unfiltered),
			type: ["status"],
			user: Record("user", user.id),
		})
		return { success: m.home_status_posted() }
	}
)
