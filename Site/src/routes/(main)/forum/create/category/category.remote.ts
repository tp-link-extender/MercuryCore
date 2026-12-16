import { redirect } from "@sveltejs/kit"
import { type } from "arktype"
import { authorise } from "#lib/server/auth.ts"
import { createCategory } from "#lib/server/db/forums.ts"
import exclude from "#lib/server/exclude.ts"
import { ratelimitRemote } from "#lib/server/ratelimit.ts"
import type { ClientForm } from "#lib/validate.ts"
import { form, getRequestEvent } from "$app/server"

const schema = type({
	description: "1 <= string <= 300",
	name: "1 <= string <= 50",
})

export const formData = form(schema, async ({ description, name }, issues) => {
	exclude("Forum")
	const { locals, getClientAddress } = getRequestEvent()
	await authorise(locals, 5)
	// Conflicts with /forum/create
	if (name.toLowerCase() === "create")
		return issues.name("Can't park there mate")

	const limit = ratelimitRemote(issues, "forumCategory", getClientAddress, 30)
	if (limit) return limit

	await createCategory(name, description)

	redirect(302, `/forum/${encodeURIComponent(name)}`)
}) as ClientForm<typeof schema.infer>
