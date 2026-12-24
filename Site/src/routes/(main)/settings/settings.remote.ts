import { invalid, redirect } from "@sveltejs/kit"
import { type } from "arktype"
import { m } from "#lib/paraglide/messages.js"
import { authorise, cookieName, cookieOptions } from "#lib/server/auth.ts"
import config from "#lib/server/config.ts"
import {
	changePassword,
	passwordHashOf,
	setCss,
	updateProfile,
} from "#lib/server/db/accounts.ts"
import {
	createSession,
	invalidateAllSessions,
} from "#lib/server/db/sessions.ts"
import filter from "#lib/server/filter.ts"
import { hashPassword, verifyPassword } from "#lib/server/password.ts"
import { ratelimitRemoteKey } from "#lib/server/ratelimit.ts"
import { Record } from "#lib/server/surreal.ts"
import type { ClientForm } from "#lib/validate.ts"
import { form, getRequestEvent } from "$app/server"

const themeNames = config.Themes.map(t => t.Name)

const profileSchema = type({
	"description?": "string <= 1000",
	theme: type.enumerated(...themeNames).pipe.try(t => {
		const index = themeNames.indexOf(t)
		if (index === -1) throw new Error("must be a valid theme")
		return index
	}),
})
// The current password may predate the 16-character minimum, so only new passwords are held to it
const passwordSchema = type({
	_cnpassword: "16 <= string <= 6969",
	_cpassword: "1 <= string <= 6969",
	_npassword: "16 <= string <= 6969",
})
const sessionSchema = type({
	_password: "1 <= string <= 6969",
})
const stylingSchema = type({
	"css?": "string <= 10000",
})

export const profileForm: ClientForm<typeof profileSchema.inferIn> = form(
	profileSchema,
	async ({ description, theme }, issues) => {
		const { locals } = getRequestEvent()
		const { user } = await authorise(locals)

		// Every changed description is kept in the user's history, so changes can't be unlimited
		const limit = ratelimitRemoteKey(issues, "profile", user.id, 600, 30)
		if (limit) invalid(limit)

		await updateProfile(user.id, {
			description: description && filter(description),
			theme,
		})

		return { success: m.account_profile_updated() }
	}
)

export const passwordForm: ClientForm<typeof passwordSchema.infer> = form(
	passwordSchema,
	async ({ _cpassword, _npassword, _cnpassword }, issues) => {
		const { cookies, locals } = getRequestEvent()
		const { user } = await authorise(locals)

		// Failures are thrown with invalid rather than returned, as a returned issue counts as a success and resets the form, clearing what was typed
		if (_npassword !== _cnpassword)
			invalid(issues._cnpassword(m.recover_reset_mismatch()))
		if (_npassword === _cpassword)
			invalid(issues._npassword(m.account_password_same()))

		// Counted per account, shared with the sessions form, so a stolen session can't be used to guess the password
		const limit = ratelimitRemoteKey(
			issues,
			"currentPassword",
			user.id,
			300,
			10
		)
		if (limit) invalid(limit)

		const hashedPassword = await passwordHashOf(user.id)
		if (!(await verifyPassword(_cpassword, hashedPassword)))
			invalid(issues._cpassword(m.account_password_incorrect()))

		const newHash = await hashPassword(_npassword)
		if (!(await changePassword(user.id, hashedPassword, newHash)))
			invalid(issues._cpassword(m.account_password_incorrect()))

		// All sessions, including this one, were just ended
		const session = await createSession(Record("user", user.id), newHash)
		// The password was changed again straight after
		if (!session) redirect(302, "/login")
		cookies.set(cookieName, session, cookieOptions)

		return { success: m.account_password_updated() }
	}
)

export const sessionForm: ClientForm<typeof sessionSchema.infer> = form(
	sessionSchema,
	async ({ _password }, issues) => {
		const { cookies, locals } = getRequestEvent()
		const { user } = await authorise(locals)

		const limit = ratelimitRemoteKey(
			issues,
			"currentPassword",
			user.id,
			300,
			10
		)
		if (limit) invalid(limit)

		const hashedPassword = await passwordHashOf(user.id)
		if (!(await verifyPassword(_password, hashedPassword)))
			invalid(issues._password(m.account_password_incorrect()))

		await invalidateAllSessions(user.id)
		cookies.delete(cookieName, { path: "/" })

		redirect(302, "/login")
	}
)

export const stylingForm: ClientForm<typeof stylingSchema.infer> = form(
	stylingSchema,
	async ({ css }) => {
		const { locals } = getRequestEvent()
		const { user } = await authorise(locals)

		if (css === "undefined")
			return { success: m.account_styling_already_saved() }

		await setCss(user.id, css)

		return { success: m.account_styling_updated() }
	}
)
