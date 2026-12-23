import { stipend } from "economy/api"
import { User } from "economy/types"
import { cookieName, cookieOptions } from "#lib/server/auth.ts"
import { createSession, isModerated } from "#lib/server/db/sessions.ts"
import { authenticate, loginSchema } from "#lib/server/login.ts"
import {
	mobilePost,
	mobileReply,
	mobileUserInfo,
} from "#lib/server/mobileSession.ts"
import type { RequestEvent } from "./$types"

export async function POST(event: RequestEvent): Promise<Response> {
	if (!mobilePost(event))
		return mobileReply({ Status: "InvalidRequest" }, 403)
	if (event.locals.moderated)
		return mobileReply({ Status: "AccountNotApproved" }, 403)
	const form = await event.request.formData()
	const credentials = {
		_password: form.get("password"),
		username: form.get("username"),
	}
	if (!loginSchema.allows(credentials))
		return mobileReply({ Status: "InvalidCredentials" }, 400)
	const user = await authenticate(credentials, event.getClientAddress)
	if (user === "limited")
		return mobileReply({ Status: "TooManyAttempts" }, 429)
	if (user === "invalid")
		return mobileReply({ Status: "InvalidCredentials" }, 401)
	const { id } = user.id
	if (typeof id !== "string") throw new TypeError("Invalid user ID")
	if (await isModerated(id))
		return mobileReply({ Status: "AccountNotApproved" }, 403)
	await stipend(event.fetch, new User(id))
	const UserInfo = await mobileUserInfo(event.fetch, {
		id,
		permissionLevel: user.permissionLevel,
		username: user.username,
	})
	const token = await createSession(
		user.id,
		user.hashedPassword,
		event.locals.session
	)
	if (!token) return mobileReply({ Status: "InvalidCredentials" }, 401)
	event.cookies.set(cookieName, token, cookieOptions)
	return mobileReply({ Status: "OK", UserInfo })
}
