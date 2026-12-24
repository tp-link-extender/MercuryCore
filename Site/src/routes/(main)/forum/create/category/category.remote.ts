import { invalid, redirect } from "@sveltejs/kit"
import { type } from "arktype"
import { m } from "#lib/paraglide/messages.js"
import { authorise } from "#lib/server/auth.ts"
import { writeAuditLog } from "#lib/server/db/audit.ts"
import { categoryIdOf, createCategory } from "#lib/server/db/forums.ts"
import exclude from "#lib/server/exclude.ts"
import { ratelimitRemote } from "#lib/server/ratelimit.ts"
import { Record } from "#lib/server/surreal.ts"
import type { ClientForm } from "#lib/validate.ts"
import { form, getRequestEvent } from "$app/server"

const schema = type({
	description: "1 <= string <= 300",
	name: "1 <= string <= 50",
})

export const formData = form(schema, async ({ description, name }, issues) => {
	exclude("Forum")
	const { locals, getClientAddress } = getRequestEvent()
	const { user } = await authorise(locals, 5)
	// Conflicts with /forum/create
	if (name.toLowerCase() === "create")
		invalid(issues.name(m.social_category_name_reserved()))
	// Categories are found by name without case, so a second one with the same name could never be opened
	if (await categoryIdOf(name))
		invalid(issues.name(m.social_category_exists()))

	const limit = ratelimitRemote(issues, "forumCategory", getClientAddress, 30)
	if (limit) invalid(limit)

	await createCategory(name, description)
	await writeAuditLog(
		"Administration",
		`Create forum category ${name}`,
		Record("user", user.id)
	)

	redirect(302, `/forum/${encodeURIComponent(name)}`)
}) as ClientForm<typeof schema.infer>
