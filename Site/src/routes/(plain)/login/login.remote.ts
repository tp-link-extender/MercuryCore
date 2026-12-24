import { invalid, redirect } from "@sveltejs/kit"
import { m } from "#lib/paraglide/messages.js"
import {
	isLocale,
	cookieName as localeCookieName,
} from "#lib/paraglide/runtime.js"
import {
	cookieName,
	cookieOptions,
	localeCookieOptions,
} from "#lib/server/auth.ts"
import { createSession } from "#lib/server/db/sessions.ts"
import { authenticate, loginSchema as schema } from "#lib/server/login.ts"
import { tooManyRequestsMessage } from "#lib/server/ratelimit.ts"
import type { ClientForm } from "#lib/validate.ts"
import { form, getRequestEvent } from "$app/server"

export const formData: ClientForm<typeof schema.infer> = form(
	schema,
	async ({ username, _password }, issues) => {
		const { cookies, locals, getClientAddress } = getRequestEvent()
		if (locals.session) redirect(302, "/home")

		const user = await authenticate(
			{ _password, username },
			getClientAddress
		)
		if (user === "limited") invalid(issues(tooManyRequestsMessage()))
		if (user === "invalid") invalid(issues(m.login_invalid()))

		const token = await createSession(user.id, user.hashedPassword)
		if (!token) invalid(issues(m.login_invalid()))

		cookies.set(cookieName, token, cookieOptions)
		if (isLocale(user.locale))
			cookies.set(localeCookieName, user.locale, localeCookieOptions)

		redirect(302, "/home")
	}
)
