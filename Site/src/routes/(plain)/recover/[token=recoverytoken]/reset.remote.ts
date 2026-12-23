import { redirect } from "@sveltejs/kit"
import { type } from "arktype"
import { m } from "#lib/paraglide/messages.js"
import { cookieName, cookieOptions } from "#lib/server/auth.ts"
import { consumeRecoveryToken, resetPassword } from "#lib/server/db/accounts.ts"
import { createSession } from "#lib/server/db/sessions.ts"
import { hashPassword } from "#lib/server/password.ts"
import { ratelimitRemote } from "#lib/server/ratelimit.ts"
import { hashRecoveryToken } from "#lib/server/recoveryToken.ts"
import type { ClientForm } from "#lib/validate.ts"
import { form, getRequestEvent } from "$app/server"

const schema = type({
	_cnpassword: "16 <= string <= 6969",
	_npassword: "16 <= string <= 6969",
	// 32 random bytes in base64url, matching the route matcher; anything else never reaches the hash
	token: type(/^[\w-]{43}$/).configure({
		problem: "must be a valid recovery token",
	}),
})

export const formData: ClientForm<typeof schema.infer> = form(
	schema,
	async ({ token, _npassword, _cnpassword }, issues) => {
		const { cookies, getClientAddress } = getRequestEvent()

		const limit = ratelimitRemote(issues, "reset", getClientAddress, 60, 5)
		if (limit) return limit

		if (_npassword !== _cnpassword)
			return issues._cnpassword(m.recover_reset_mismatch())

		// Use up the token before hashing the password, so requests without a valid token can't make the server do expensive work
		const user = await consumeRecoveryToken(hashRecoveryToken(token))
		if (!user) return issues(m.recover_reset_invalid_token())

		const hashedPassword = await hashPassword(_npassword)
		await resetPassword(user, hashedPassword)

		const session = await createSession(user, hashedPassword)
		// The password was changed again straight after
		if (!session) redirect(302, "/login")
		cookies.set(cookieName, session, cookieOptions)

		redirect(302, "/home")
	}
)
