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
import { ratelimitRemote, ratelimitRemoteKey } from "#lib/server/ratelimit.ts"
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

		const user = await findLoginUser(username)

		// Checked even when the user doesn't exist, so the response time doesn't reveal which usernames are registered
		const valid = await verifyPassword(_password, user?.hashedPassword)
		// remove this statement and we'll end up like Mercury 1 💀
		if (!user || !valid) {
			// Counted only after a failed attempt, so someone who knows a username can't keep its owner locked out with wrong passwords; a correct password always signs in
			const userLimit = ratelimitRemoteKey(
				issues,
				"loginUser",
				username.toLowerCase(),
				300,
				10
			)
			if (userLimit) return userLimit

			// Don't give any extra information which may be useful to attackers
			return issues(m.login_invalid())
		}

		cookies.set(cookieName, await createSession(user.id), cookieOptions)
		if (isLocale(user.locale))
			cookies.set(localeCookieName, user.locale, cookieOptions)

		redirect(302, "/home")
	}
)
