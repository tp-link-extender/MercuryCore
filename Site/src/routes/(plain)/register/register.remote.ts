import { invalid, redirect } from "@sveltejs/kit"
import { type } from "arktype"
import { m } from "#lib/paraglide/messages.js"
import { getLocale } from "#lib/paraglide/runtime.js"
import { cookieName, cookieOptions } from "#lib/server/auth.ts"
import config from "#lib/server/config.ts"
import {
	accountRegistered,
	createInitialAccount,
	createUser,
	type Registration,
	regKeyUsesLeft,
} from "#lib/server/db/accounts.ts"
import { findWhere } from "#lib/server/db/records.ts"
import { createSession } from "#lib/server/db/sessions.ts"
import { hashPassword } from "#lib/server/password.ts"
import { ratelimitRemote } from "#lib/server/ratelimit.ts"
import { toRawId } from "#lib/server/recordId.ts"
import requestRender from "#lib/server/requestRender.ts"
import { grantStarterPlace } from "#lib/server/starterPlace.ts"
import { Record, type RecordId } from "#lib/server/surreal.ts"
import { usernameTest } from "#lib/typeTests.ts"
import type { ClientForm } from "#lib/validate.ts"
import { form, getRequestEvent } from "$app/server"

const emailProblem = (): string => m.public_email_invalid()

const schemaInitial = type({
	_cpassword: "16 <= string <= 6969",
	_password: "16 <= string <= 6969",
	username: usernameTest,
})
const schema = type({
	username: usernameTest,
	...(config.Registration.Emails && {
		email: type("string <= 254")
			.and(type(/^[^\s@]+@[^\s@]+$/))
			.configure({
				problem: emailProblem,
			}),
	}), // https://youtu.be/mrGfahzt-4Q?t=1563
	_cpassword: "16 <= string <= 6969",
	_password: "16 <= string <= 6969",
	...(config.Registration.Keys.Enabled && {
		regkey: "1 <= string <= 6969",
	}),
})

const prefix = config.Registration.Keys.Prefix

/** Requests the new user's avatar render, then starts their session and sends them home. */
async function finishSignUp(
	f: typeof globalThis.fetch,
	{ user, place }: Registration,
	username: string,
	hashedPassword: string
): Promise<void> {
	await grantStarterPlace(f, user, place)
	try {
		await requestRender(f, "Avatar", toRawId(user.id), username)
	} catch {}

	const { cookies } = getRequestEvent()
	const session = await createSession(user, hashedPassword)
	if (!session) redirect(302, "/login")
	cookies.set(cookieName, session, cookieOptions)

	redirect(302, "/home")
}

// Failures are thrown with invalid rather than returned, as a returned issue counts as a success and resets the form, clearing what was typed
export const register: ClientForm<typeof schema.infer> = form(
	schema,
	async ({ username, email, _password, _cpassword, regkey }, issues) => {
		const { fetch: f, locals, getClientAddress } = getRequestEvent()
		if (locals.session) return redirect(302, "/home")

		const limit = ratelimitRemote(
			issues,
			"register",
			getClientAddress,
			600,
			5
		)
		if (limit) invalid(limit)

		if (_cpassword !== _password) invalid(m.register_passwords_mismatch())

		// Checked before the uniqueness checks, so an invite-only instance can't be used to enumerate usernames or email addresses without a valid key
		let key: RecordId<"regKey"> | undefined
		if (config.Registration.Keys.Enabled) {
			// The prefix is plain config, so metacharacters in it must stay literal instead of being read as a pattern
			const keyId = regkey.startsWith(prefix)
				? regkey.slice(prefix.length)
				: ""
			if (!keyId) invalid(issues.regkey(m.register_regkey_invalid()))

			key = Record("regKey", keyId)

			const regkeyCheck = await regKeyUsesLeft(key)
			if (!regkeyCheck)
				invalid(issues.regkey(m.register_regkey_expired()))
			if (regkeyCheck.usesLeft < 1)
				invalid(issues.regkey(m.register_regkey_used_up()))
		}

		const userCheck = await findWhere(
			"user",
			"usernameLower = string::lowercase($username)",
			{ username }
		)
		if (userCheck) invalid(issues.username(m.register_username_taken()))

		if (config.Registration.Emails) {
			const emailCheck = await findWhere(
				"user",
				"emailLower = string::lowercase(string::trim($email))",
				{
					email,
				}
			)
			if (emailCheck) invalid(issues.email(m.register_email_taken()))
		}

		// I still love scrypt, though argon2 is better supported
		const hashedPassword = await hashPassword(_password)
		let registration: Registration | undefined
		try {
			registration = await createUser({
				bodyColours: config.DefaultBodyColors,
				email,
				hashedPassword,
				key,
				locale: getLocale(),
				username,
			})
		} catch (err) {
			if (!(err instanceof Error)) throw err
			// Another request registered this email address or username first. The same username in the same case breaks usernameI, and in another case usernameLowerI
			if (err.message.includes("`emailLowerI`"))
				invalid(issues.email(m.register_email_taken()))
			if (/`username(Lower)?I`/.test(err.message))
				invalid(issues.username(m.register_username_taken()))
			// The database is stricter about addresses than the schema, for example about "a..b@example.com"
			if (err.message.includes("for field `email`"))
				invalid(issues.email(emailProblem()))
			throw err
		}
		if (!registration) {
			if (key) invalid(issues.regkey(m.register_regkey_expired()))
			throw new Error("Failed to create user")
		}

		await finishSignUp(f, registration, username, hashedPassword)
	}
)
// This is the initial account creation, which is only allowed if there are no existing users.
export const initialAccount: ClientForm<typeof schemaInitial.infer> = form(
	schemaInitial,
	async ({ username, _password, _cpassword }, issues) => {
		const { fetch: f, locals, getClientAddress } = getRequestEvent()
		if (locals.session) return redirect(302, "/home")

		// limited like register, since each attempt hashes a password
		const limit = ratelimitRemote(
			issues,
			"register",
			getClientAddress,
			600,
			5
		)
		if (limit) invalid(limit)

		if (_cpassword !== _password) invalid(m.register_passwords_mismatch())
		if (await accountRegistered()) invalid(m.register_already_registered())

		// This is the kind of stuff that always breaks due to never getting tested
		// Remember: untested === unworking
		const hashedPassword = await hashPassword(_password)
		let registration: Registration | undefined
		try {
			registration = await createInitialAccount({
				bodyColours: config.DefaultBodyColors,
				hashedPassword,
				locale: getLocale(),
				username,
			})
		} catch (err) {
			// Another request created the initial account first
			if (await accountRegistered())
				invalid(m.register_already_registered())
			throw err
		}
		if (!registration) throw new Error("Failed to create initial account")

		await finishSignUp(f, registration, username, hashedPassword)
	}
)
