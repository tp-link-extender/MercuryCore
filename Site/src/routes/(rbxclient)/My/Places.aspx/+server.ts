import type { RequestEvent } from "./$types"

// Studio 2013 opens this URL in CEF. Never cache a choice based on a previous login.
export function GET({ locals }: Pick<RequestEvent, "locals">): Response {
	const signedIn = locals.session && locals.user && !locals.moderated
	return new Response(null, {
		status: 303,
		headers: {
			location: signedIn ? "/studio/places" : "/studio/login",
			"cache-control": "private, no-store",
		},
	})
}
