import { redirect } from "@sveltejs/kit"
import { type } from "arktype"
import { m } from "#lib/paraglide/messages.js"
import {
	isLocale,
	cookieName as localeCookieName,
} from "#lib/paraglide/runtime.js"
import { cookieName, cookieOptions } from "#lib/server/auth.ts"
import { findLoginUser } from "#lib/server/db/accounts.ts"
import { createSession } from "#lib/server/db/sessions.ts"
import { verifyPassword } from "#lib/server/password.ts"
import {
	ratelimitRemote,
	ratelimitRemoteKey,
	resetLimit,
} from "#lib/server/ratelimit.ts"
import { usernameTest } from "#lib/typeTests.ts"
import type { ClientForm } from "#lib/validate.ts"
import { form, getRequestEvent } from "$app/server"

const schema = type({
	_password: "1 <= string <= 6969",
	username: usernameTest,
})

export const formData: ClientForm<typeof schema.infer> = form(
	schema,
	async ({ username, _password }, issues) => {
		const { cookies, locals, getClientAddress } = getRequestEvent()
		if (locals.session) redirect(302, "/home")

		// Per address against guessing many accounts
		const limit = ratelimitRemote(
			issues,
			"login",
			getClientAddress,
			300,
			10
		)
		if (limit) return limit

		// Checked before verifying, so rotating addresses can't make unlimited guesses against one account. A correct password clears the failures, and the window is short so a deliberate lockout only lasts a few minutes
		const usernameKey = username.toLowerCase()
		const userLimit = ratelimitRemoteKey(
			issues,
			"loginUser",
			usernameKey,
			300,
			10
		)
		if (userLimit) return userLimit

		const user = await findLoginUser(username)

		// Checked even when the user doesn't exist, so the response time doesn't reveal which usernames are registered
		const valid = await verifyPassword(_password, user?.hashedPassword)
		// remove this statement and we'll end up like Mercury 1 💀
		if (!user || !valid) {
			// Don't give any extra information which may be useful to attackers
			return issues(m.login_invalid())
		}

		resetLimit("loginUser", usernameKey)
		cookies.set(cookieName, await createSession(user.id), cookieOptions)
		if (isLocale(user.locale))
			cookies.set(localeCookieName, user.locale, cookieOptions)

		redirect(302, "/home")
	}
)
