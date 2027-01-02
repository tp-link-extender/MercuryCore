import { deliverRevocations } from "#lib/server/db/revocations.ts"
// "'Hooks' are app-wide functions you declare that SvelteKit will call in response to specific events, giving you fine-grained control over the framework's behaviour."
// See https://svelte.dev/docs/kit/hooks for more info.

import { type RequestEvent, redirect } from "@sveltejs/kit"
import type { Handle, HandleServerError, ServerInit } from "@sveltejs/kit/hooks"
import { stipend } from "economy/api"
import { User as EconUser } from "economy/types"
import { formatDateTime } from "#lib/i18n.ts"
import {
	getTextDirection,
	isLocale,
	cookieName as localeCookieName,
} from "#lib/paraglide/runtime.js"
import { paraglideMiddleware } from "#lib/paraglide/server.js"
import {
	cookieName,
	cookieOptions,
	localeCookieOptions,
} from "#lib/server/auth.ts"
import { startStarterPlaceBackfill } from "#lib/server/backfillStarterPlaces.ts"
import { colours } from "#lib/server/colours.ts"
import config from "#lib/server/config.ts"
import {
	isModerated,
	recordSeen,
	validateSession,
} from "#lib/server/db/sessions.ts"
import { isMediaRoute } from "#lib/server/mediaRoute.ts"
import { sweepPreviews } from "#lib/server/previewCache.ts"
import { readablePath, redactSearch } from "#lib/server/redact.ts"
import { styleText } from "#lib/server/styleText.ts"
import { building } from "$app/env"

export const init: ServerInit = () => {
	if (building) return
	const stopBackfill = startStarterPlaceBackfill()
	import.meta.hot?.dispose(stopBackfill)
	queueMicrotask(deliverRevocations)
	const removals = setInterval(deliverRevocations, 2000)
	removals.unref()
	import.meta.hot?.dispose(() => clearInterval(removals))
	const clean = (): Promise<void> =>
		sweepPreviews().catch(err =>
			console.error("Preview cleanup failed", err)
		)
	queueMicrotask(clean)
	const timer = setInterval(clean, 60_000)
	timer.unref()
	import.meta.hot?.dispose(() => clearInterval(timer))
}

const { magenta, red, yellow, green, blue, gray } = colours
const methodColours: { [_: string]: string } = Object.freeze({
	GET: green("GET"),
	POST: yellow("POST"),
})
const pathnameColours = Object.freeze({
	admin: red,
	api: green,
	download: yellow,
	login: blue,
	moderation: yellow,
	place: magenta,
	register: blue,
	report: yellow,
	statistics: yellow,
})

function pathnameColour(pathname: string) {
	for (const [prefix, colour] of Object.entries(pathnameColours))
		if (pathname.startsWith(`/${prefix}`)) return colour(pathname)

	return pathname
}

// Account recovery tokens are in the path, so they mustn't end up in logs
const redact = (pathname: string) =>
	pathname.startsWith("/recover/") ? "/recover/[redacted]" : pathname

const time = () => (config.Logging.Time ? gray(formatDateTime(new Date())) : "")

const userLog = (user: SessionUser | null) =>
	user
		? blue(user.username) +
			" ".repeat(Math.max(0, 21 - user.username.length))
		: yellow("Logged-out user      ")

// Studio's own pages have their own stylesheets, so they don't get the user's theme or custom CSS
const studioPages: readonly RegExp[] = Object.freeze([
	/^\/studio\/(login|places|toolbox|publish)$/,
	/^\/studio\/publish\/create$/,
	/^\/studio\/selection(\/|$)/,
])

function logRequest(event: RequestEvent) {
	// Remote calls arrive with the pathname of the page they were made from substituted in, so logging them here would record page POSTs that never happened (the layout's 60-second status ping among them); remote handlers log their own outcomes instead
	if (!config.Logging.Requests || event.isRemoteRequest) return

	// Fancy logging: time(?), user, method, and path
	const { pathname, search } = event.url
	const { method } = event.request
	console.log(
		time(),
		userLog(event.locals.user),
		methodColours[method] || method,
		" ".repeat(Math.max(0, 7 - method.length)),
		pathnameColour(
			redact(readablePath(pathname)) +
				(pathname.startsWith("/persistence/")
					? ""
					: redactSearch(search))
		)
	)
}

// Defaults for every response, including redirects and API replies. A page or endpoint that sets one of these itself keeps its own value
const defaultHeaders = Object.freeze({
	"Referrer-Policy": "strict-origin-when-cross-origin",
	"X-Content-Type-Options": "nosniff",
	"X-Frame-Options": "SAMEORIGIN",
})

/** Adds the user's theme and custom CSS to an HTML page, before the </body> tag. */
async function withStyles(
	res: Response,
	user: SessionUser | null
): Promise<Response> {
	// A theme removed from the config leaves users with a stored index that no longer exists, so fall back to the first theme rather than failing every page they request
	const theme = config.Themes[user?.theme ?? 0] ?? config.Themes[0]
	const file = Bun.file(`../Assets/${theme.Path}`)
	const themecss = await file.text()
	const customcss = user?.css
		? `<style id="custom-css">${styleText(user.css)}</style>`
		: ""

	// duplicate the response to avoid modifying the original
	// A function replacement, so patterns like $& in the user's CSS are inserted as written
	const text = (await res.clone().text()).replace(
		"</body>",
		() => `<style>${themecss}</style>${customcss}</body>`
	)

	res.headers.delete("content-length") // prevent cutoff, since the body was modified

	return new Response(text, {
		headers: res.headers,
		status: res.status,
		statusText: res.statusText,
	})
}

async function finish({ event, resolve }: Parameters<Handle>[0]) {
	logRequest(event)

	const res = await resolve(event)
	for (const [name, value] of Object.entries(defaultHeaders))
		if (!res.headers.has(name)) res.headers.set(name, value)

	const { pathname } = event.url
	if (
		!res.headers.get("content-type")?.includes("text/html") ||
		studioPages.some(page => page.test(pathname))
	)
		return res

	return withStyles(res, event.locals.user)
}

// Client and Studio endpoints, by path or route ID, which answer moderated users with a protocol response rather than a redirect
const moderatedRoutes: ReadonlySet<string | null> = new Set([
	"/marketplace/productinfo",
	"/mobileapi/login",
	"/mobileapi/logout",
	"/mobileapi/userinfo",
	"/My/Places.aspx",
	"/game/GetCurrentUser.ashx",
	"/studio/login",
	"/studio/places",
	"/studio/toolbox",
	"/IDE/ClientToolbox.aspx",
	"/studio/toolbox/[id=asset]",
	"/studio/toolbox/file",
	"/studio/places/[id]/edit",
	"/studio/places/[id]/publish",
	"/studio/places/[id]/thumbnail",
	"/studio/publish",
	"/studio/selection",
	"/studio/selection/create",
	"/studio/selection/page/[page]",
	"/studio/selection/publish",
	"/studio/publish/create",
	"/studio/logout",
	"/studio/session",
	"/my/account/json",
])

async function handleRequest(e: Parameters<Handle>[0]) {
	const { event } = e

	event.locals.moderated = false
	event.locals.session = null
	event.locals.user = null

	const token = event.cookies.get(cookieName)
	if (!token) return finish(e)

	// A dead token's cookie is left for the next login to replace. Changing a password replaces the cookie while other requests, such as images, may still be in flight with the old token, and clearing it in a late response would log the user out
	const { extended, session, user } = await validateSession(token)
	if (!session || !user) return finish(e)

	event.locals.session = session
	event.locals.user = user
	// Only renewed along with the session, as setting it on every response would let a late one put an old token back
	if (extended) event.cookies.set(cookieName, session, cookieOptions)
	if (
		isLocale(user.locale) &&
		event.cookies.get(localeCookieName) !== user.locale
	)
		event.cookies.set(localeCookieName, user.locale, localeCookieOptions)

	const { pathname } = event.url
	// Media requests can repeat during browsing and playback, so skip recording presence and sending the stipend.
	const media = isMediaRoute(pathname)

	if (!media) await recordSeen(user.id)
	const moderated = await isModerated(user.id)
	event.locals.moderated = moderated

	if (
		moderated &&
		!event.isRemoteRequest &&
		(moderatedRoutes.has(pathname) || moderatedRoutes.has(event.route.id))
	)
		return finish(e)

	if (
		moderated &&
		!["/moderation", "/api"].includes(pathname) &&
		!pathname.startsWith("/api/avatar")
	)
		redirect(302, "/moderation")

	// Mobile login processes the stipend for the account that signs in, which may differ from the current session.
	if (media || (!event.isRemoteRequest && pathname === "/mobileapi/login"))
		return finish(e)

	if (!(await stipend(event.fetch, new EconUser(user.id))))
		console.error("Stipend not confirmed by the Economy service")

	return finish(e)
}

// Ran every time a dynamic request is made.
// Requests for prerendered pages do not trigger this hook.
export function handle(e: Parameters<Handle>[0]) {
	return paraglideMiddleware(e.event.request, ({ request, locale }) => {
		const event = { ...e.event, request }
		event.locals.locale = locale

		const resolve: Parameters<Handle>[0]["resolve"] = (ev, options) =>
			e.resolve(ev, {
				...options,
				async transformPageChunk(chunk) {
					const html = options?.transformPageChunk
						? await options.transformPageChunk(chunk)
						: chunk.html
					return (html ?? chunk.html)
						.replace("%lang%", locale)
						.replace("%dir%", getTextDirection(locale))
				},
			})

		return handleRequest({ ...e, event, resolve })
	})
}

export function handleError({ kind, error }: Parameters<HandleServerError>[0]) {
	// Expected errors, thrown with error(), were never passed to handleError before SvelteKit 3, so they stay out of the logs
	if (kind === "app") return

	if (typeof error === "object" && error != null) {
		const { status } = error as { status?: number }
		if (status) {
			console.error(status, red(JSON.stringify(error) ?? ""))
			return
		}
	}

	// Simple error logging (not a stack trace)
	if (!config.Logging.FormattedErrors) console.error(error)
	else console.error(red(String(error)))
}
