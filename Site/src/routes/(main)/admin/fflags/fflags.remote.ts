import { type } from "arktype"
import { authorise } from "#lib/server/auth.ts"
import { writeAuditLog } from "#lib/server/db/audit.ts"
import { editFlags, settingsPath } from "#lib/server/fflags.ts"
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

	await editFlags(settingsPath, flags => {
		const current = flags[name]
		// A flag that holds a number stays a number, as the client reads it that way
		const isNumber =
			typeof current === "number" &&
			value.trim() !== "" &&
			Number.isFinite(Number(value))
		flags[name] = isNumber ? Number(value) : value
	})

	await writeAuditLog(
		"Administration",
		`Set FFlag ${name} to ${value}`,
		Record("user", user.id)
	)

	return { success: `${name} saved` }
})

export const removeForm = form(removeSchema, async ({ name }, issues) => {
	const { locals } = getRequestEvent()
	const { user } = await authorise(locals, 5)

	const removed = await editFlags(settingsPath, flags => {
		if (!Object.hasOwn(flags, name)) return false
		Reflect.deleteProperty(flags, name)
		return true
	})
	if (!removed) return issues("Flag not found")

	await writeAuditLog(
		"Administration",
		`Remove FFlag ${name}`,
		Record("user", user.id)
	)

	return { success: `${name} removed` }
})
