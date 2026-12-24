import { invalid } from "@sveltejs/kit"
import { type } from "arktype"
import { m } from "#lib/paraglide/messages.js"
import { authorise } from "#lib/server/auth.ts"
import { setPasswordOf } from "#lib/server/db/accounts.ts"
import { writeAuditLog } from "#lib/server/db/audit.ts"
import { hashPassword } from "#lib/server/password.ts"
import { ratelimitRemote } from "#lib/server/ratelimit.ts"
import { Record } from "#lib/server/surreal.ts"
import { usernameTest } from "#lib/typeTests.ts"
import type { ClientForm } from "#lib/validate.ts"
import { form, getRequestEvent } from "$app/server"

const schema = type({
	_password: "16 <= string <= 6969",
	username: usernameTest,
})

// Rejections are thrown with invalid rather than returned, so the form keeps the values that were submitted. A returned issue counts as a success to the client, which resets the form
export const formData: ClientForm<typeof schema.infer> = form(
	schema,
	async ({ username, _password }, issues) => {
		const { locals, getClientAddress } = getRequestEvent()
		const { user } = await authorise(locals, 5)

		const limit = ratelimitRemote(
			issues,
			"changePassword",
			getClientAddress,
			30
		)
		if (limit) invalid(limit)

		// Outside the try, as invalid throws and the catch would otherwise report it as an error
		let ok = false
		try {
			ok = await setPasswordOf(username, await hashPassword(_password))
		} catch (e) {
			console.error(e)
			invalid(issues(m.admin_error_occurred()))
		}
		if (!ok) invalid(issues(m.admin_user_not_found()))

		await writeAuditLog(
			"Account",
			`Change account password for ${username}`,
			Record("user", user.id)
		)

		return { success: m.admin_password_changed() }
	}
)
