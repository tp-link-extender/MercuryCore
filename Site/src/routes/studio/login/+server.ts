import { redirect } from "@sveltejs/kit"
import { render } from "svelte/server"
import { m } from "#lib/paraglide/messages.js"
import { cookieName, cookieOptions } from "#lib/server/auth.ts"
import config from "#lib/server/config.ts"
import { createSession, isModerated } from "#lib/server/db/sessions.ts"
import { authenticate, loginSchema } from "#lib/server/login.ts"
import { mobilePost } from "#lib/server/mobileSession.ts"
import { tooManyRequestsMessage } from "#lib/server/ratelimit.ts"
import { studioPage } from "../studioPage.ts"
import type { RequestEvent } from "./$types"
import StudioLogin from "./StudioLogin.svelte"
import css from "./studio.css?raw"

// One self-contained document for Qt WebKit and CEF, without hydration or remote forms.
async function page(
	{ locals }: RequestEvent,
	message?: string,
	status = 200
): Promise<Response> {
	const { head, body } = await render(StudioLogin, {
		props: {
			descriptions: Object.entries(config.Branding.Descriptions),
			message: locals.moderated ? m.studio_moderated() : message,
			name: config.Name,
			tagline: config.Branding.Tagline,
			username: locals.user?.username,
		},
	})
	return studioPage(locals, { body, head }, css, status)
}

export const GET = (event: RequestEvent): Promise<Response> => {
	if (event.locals.user && event.locals.session && !event.locals.moderated)
		redirect(303, "/studio/places")
	return page(event)
}

export async function POST(event: RequestEvent): Promise<Response> {
	if (!mobilePost(event)) return new Response(null, { status: 403 })
	if (event.locals.session) redirect(303, "/studio/places")

	const form = await event.request.formData()
	const credentials = {
		_password: form.get("_password"),
		username: form.get("username"),
	}
	if (!loginSchema.allows(credentials))
		return page(event, m.login_invalid(), 400)
	const user = await authenticate(credentials, event.getClientAddress)
	if (user === "limited") return page(event, tooManyRequestsMessage(), 429)
	if (user === "invalid") return page(event, m.login_invalid(), 401)
	const { id } = user.id
	if (typeof id !== "string") throw new TypeError("Invalid user ID")
	if (await isModerated(id)) return page(event, m.studio_moderated(), 403)
	const token = await createSession(user.id, user.hashedPassword)
	if (!token) return page(event, m.login_invalid(), 401)
	event.cookies.set(cookieName, token, cookieOptions)
	redirect(303, "/studio/places")
}
