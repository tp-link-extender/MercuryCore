// we've come full circle, from lucia-sveltekit 0.3 to 0.1 to Lucia 0.3 to 1.0 to 2.0 to 3.2 to now.

import { error, redirect } from "@sveltejs/kit"
import { m } from "#lib/paraglide/messages.js"
import { dev } from "$app/env"

export const cookieName = "session"
export const cookieOptions = Object.freeze({
	maxAge: 30 * 24 * 60 * 60, // 30 days
	path: "/",
	secure: !dev,
})
/** The locale cookie is read and changed by Paraglide in the browser, which can't see or replace an HttpOnly cookie. */
export const localeCookieOptions = Object.freeze({
	...cookieOptions,
	httpOnly: false,
})

/**
 * Authorises a user and returns their session and user data, or redirects them to the login page.
 * Moderated users are redirected to /moderation, as the page path of a remote call is client-controlled and can't be trusted.
 * @param locals the locals object, containing the user and their session.
 * @param level The permission level that is required.
 * @param allowModerated Whether a moderated user may proceed, for the moderation page and its own actions.
 * @returns An object containing the session and user data. If the authorisation fails, it will redirect the user to /login.
 * @example
 * const { session, user } = await authorise(locals)
 */
// Kept async so its many call sites can continue to await it
// oxlint-disable-next-line typescript/require-await, eslint/require-await
export async function authorise(
	{ moderated, session, user }: App.Locals,
	level?: number,
	allowModerated = false
) {
	if (!session || !user)
		// TODO: get session and user from getRequestEvent() locals
		redirect(302, "/login")
	if (moderated && !allowModerated) redirect(302, "/moderation")
	if (level && user.permissionLevel < level)
		error(403, m.server_page_forbidden())

	return { session, user }
}
