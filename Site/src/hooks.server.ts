// "'Hooks' are app-wide functions you declare that SvelteKit will call in response to specific events, giving you fine-grained control over the framework's behaviour."
// See https://svelte.dev/docs/kit/hooks for more info.

import { redirect } from "@sveltejs/kit"
import type { Handle, HandleServerError } from "@sveltejs/kit/hooks"
import { stipend } from "economy/api"
import { User as EconUser } from "economy/types"
import pc from "picocolors"
import { formatDateTime } from "#lib/i18n.ts"
import {
	getTextDirection,
	isLocale,
	cookieName as localeCookieName,
} from "#lib/paraglide/runtime.js"
import { paraglideMiddleware } from "#lib/paraglide/server.js"
import { cookieName, cookieOptions } from "#lib/server/auth.ts"
import config from "#lib/server/config.ts"
import {
	isModerated,
	recordSeen,
	validateSession,
} from "#lib/server/db/sessions.ts"
import { isMediaRoute } from "#lib/server/mediaRoute.ts"
import { redactSearch } from "#lib/server/redact.ts"
import { styleText } from "#lib/server/styleText.ts"

const { magenta, red, yellow, green, blue, gray } = pc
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

// Malformed percent-encoding (such as /%FF) makes decodeURI throw, so log the raw path instead
function readablePath(pathname: string) {
	try {
		return decodeURI(pathname)
	} catch {
		return pathname
	}
}

const time = () => (config.Logging.Time ? gray(formatDateTime(new Date())) : "")

const userLog = (user: SessionUser | null) =>
	user
		? blue(user.username) +
			" ".repeat(Math.max(0, 21 - user.username.length))
		: yellow("Logged-out user      ")

const slashesRegex = /\/+$/

async function finish({ event, resolve }: Parameters<Handle>[0]) {
	const { pathname, search } = event.url
	const { user } = event.locals

	// Remote calls arrive with the pathname of the page they were made from substituted in, so logging them here would record page POSTs that never happened (the layout's 60-second status ping among them); remote handlers log their own outcomes instead
	if (config.Logging.Requests && !event.isRemoteRequest) {
		// Fancy logging: time(?), user, method, and path
		const { method } = event.request
		console.log(
			time(),
			userLog(user),
			methodColours[method] || method,
			" ".repeat(Math.max(0, 7 - method.length)),
			pathnameColour(
				redact(readablePath(pathname)) + redactSearch(search)
			)
		)
	}

	const isStudio = event.request.headers
		.get("user-agent")
		?.includes("RobloxStudio/2013")
	event.locals.isStudio = isStudio || false

	if (
		isStudio &&
		!pathname.startsWith("/studio") &&
		!pathname.startsWith("/api")
	) {
		// trim trailing slash
		redirect(302, `/studio${pathname.replace(slashesRegex, "")}`)
	}

	const res = await resolve(event)

	// Defaults for every response, including redirects and API replies. A page or endpoint that sets one of these itself keeps its own value
	if (!res.headers.has("x-frame-options"))
		res.headers.set("X-Frame-Options", "SAMEORIGIN")
	if (!res.headers.has("x-content-type-options"))
		res.headers.set("X-Content-Type-Options", "nosniff")
	if (!res.headers.has("referrer-policy"))
		res.headers.set("Referrer-Policy", "strict-origin-when-cross-origin")

	if (
		!res.headers.get("content-type")?.includes("text/html") ||
		event.url.pathname === "/studio/login" ||
		event.url.pathname === "/studio/places" ||
		event.url.pathname === "/studio/toolbox" ||
		event.url.pathname === "/studio/publish" ||
		event.url.pathname === "/studio/selection" ||
		event.url.pathname.startsWith("/studio/selection/") ||
		event.url.pathname === "/studio/publish/create"
	)
		return res

	// if it's html, add the user's theme and custom CSS before the </body> tag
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

/** Clears the session from locals and stops the browser sending a token that can never work again. */
function clearSession({ event }: Parameters<Handle>[0]) {
	event.locals.moderated = false
	event.locals.session = null
	event.locals.user = null
	event.cookies.delete(cookieName, { path: "/" })
}

async function handleRequest(e: Parameters<Handle>[0]) {
	const { event } = e

	const token = event.cookies.get(cookieName)
	if (!token) {
		clearSession(e)
		return finish(e)
	}

	const { session, user } = await validateSession(token)
	if (!session || !user) {
		clearSession(e)
		return finish(e)
	}

	event.locals.session = session
	event.locals.user = user
	event.cookies.set(cookieName, session, cookieOptions)
	if (
		isLocale(user.locale) &&
		event.cookies.get(localeCookieName) !== user.locale
	)
		event.cookies.set(localeCookieName, user.locale, cookieOptions)

	const { pathname } = event.url
	// Media requests can repeat during browsing and playback, so skip recording presence and sending the stipend.
	const media = isMediaRoute(pathname)

	if (!media) await recordSeen(user.id)
	const moderated = await isModerated(user.id)
	event.locals.moderated = moderated

	// Client endpoints handle moderated sessions with a protocol response.
	if (
		moderated &&
		!event.isRemoteRequest &&
		[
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
		].some(route => route === pathname || route === event.route.id)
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

	try {
		await stipend(e.event.fetch, new EconUser(user.id))
	} catch {
		console.error("Stipend failed to process")
	}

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
