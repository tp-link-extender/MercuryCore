import { type } from "arktype"
import { m } from "#lib/paraglide/messages.js"
import { authorise } from "#lib/server/auth.ts"
import { writeAuditLog } from "#lib/server/db/audit.ts"
import { removeFlag, setFlag } from "#lib/server/fflags.ts"
import { Record } from "#lib/server/surreal.ts"
import { form, getRequestEvent } from "$app/server"

// Names are identifiers, such as DFFlagExample, so they cannot hold the characters that break the settings file or its keys
const nameTest = type("1 <= string <= 100").and(
	type(/^[A-Za-z][A-Za-z\d_]*$/).configure({
		problem:
			"must start with a letter and contain only letters, digits and underscores",
	})
)

const setSchema = type({
	name: nameTest,
	value: "1 <= string <= 1000",
})

const removeSchema = type({
	name: nameTest,
})

// Both client settings routes serve the same file, so both tabs of the admin page edit it, and share these forms
export const setForm = form(setSchema, async ({ name, value }) => {
	const { locals } = getRequestEvent()
	const { user } = await authorise(locals, 5)

	await setFlag(name, value)

	await writeAuditLog(
		"Administration",
		`Set FFlag ${name} to ${value}`,
		Record("user", user.id)
	)

	return { success: m.admin_flag_saved({ name }) }
})

export const removeForm = form(removeSchema, async ({ name }, issues) => {
	const { locals } = getRequestEvent()
	const { user } = await authorise(locals, 5)

	const removed = await removeFlag(name)
	if (!removed) return issues(m.admin_flag_not_found())

	await writeAuditLog(
		"Administration",
		`Remove FFlag ${name}`,
		Record("user", user.id)
	)

	return { success: m.admin_flag_removed({ name }) }
})
