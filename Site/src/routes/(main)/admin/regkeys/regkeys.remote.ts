import { error, invalid } from "@sveltejs/kit"
import { type } from "arktype"
import { AlreadyExistsError } from "surrealdb"
import { authorise } from "#lib/server/auth.ts"
import config from "#lib/server/config.ts"
import {
	createRegKey,
	disableRegKey,
	regKeyDisabledOf,
} from "#lib/server/db/regkeys.ts"
import { ratelimitRemote } from "#lib/server/ratelimit.ts"
import { Record } from "#lib/server/surreal.ts"
import type { ClientForm } from "#lib/validate.ts"
import { form, getRequestEvent } from "$app/server"

const schema = type({
	"enableRegKeyCustom?": "boolean",
	"enableRegKeyExpiry?": "boolean",
	regKeyCustom: "(3 <= string <= 50 | undefined)?",
	"regKeyExpiry?": "string",
	regKeyUses: type("1 <= number.integer <= 100").default(1),
})

const restricted = () => {
	if (!config.Registration.Keys.Enabled) error(404, "Not Found")
}

// Rejections are thrown with invalid rather than returned, so the form keeps the values that were submitted. A returned issue counts as a success to the client, which resets the form
export const formData: ClientForm<typeof schema.infer> = form(
	schema,
	async (
		{
			enableRegKeyCustom,
			regKeyCustom,
			enableRegKeyExpiry,
			regKeyExpiry,
			regKeyUses,
		},
		issues
	) => {
		restricted()
		const { locals, getClientAddress } = getRequestEvent()
		const { user } = await authorise(locals, 5)

		if (
			(Boolean(enableRegKeyCustom) && !regKeyCustom) ||
			(Boolean(enableRegKeyExpiry) && !regKeyExpiry)
		)
			invalid(issues("Missing fields"))

		const expiry = regKeyExpiry ? new Date(regKeyExpiry) : undefined

		if (enableRegKeyExpiry && (expiry?.getTime() || 0) < Date.now())
			invalid(issues.regKeyExpiry("Invalid date"))

		const limit = ratelimitRemote(
			issues,
			"createRegKey",
			getClientAddress,
			30
		)
		if (limit) invalid(limit)

		try {
			await createRegKey({
				creator: Record("user", user.id),
				expiry,
				regKeyCustom,
				regKeyUses,
			})
		} catch (err) {
			// honestly we should really use these error types more, idk if the only just got added or what idc
			if (!(err instanceof AlreadyExistsError)) throw err
			invalid(issues("This registration key already exists"))
		}

		return {
			success:
				"Key created successfully! Check the Keys tab for your new key.",
		}
	}
)

const disableSchema = type({
	id: "string",
})

export const disableForm = form(disableSchema, async ({ id }, issues) => {
	restricted()
	const { locals } = getRequestEvent()
	const { user } = await authorise(locals, 5)

	const disabled = await regKeyDisabledOf(id)
	if (disabled === undefined) return issues("Registration key not found")
	if (disabled)
		return issues(
			"This registration key has no uses left, so it is already disabled"
		)

	await disableRegKey(id, Record("user", user.id))

	return { success: "Registration key disabled successfully" }
})
