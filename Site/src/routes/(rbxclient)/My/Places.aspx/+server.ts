import type { RequestEvent } from "./$types"

// Studio 2013 opens this URL in CEF. Never cache a choice based on a previous login.
export function GET({ locals }: Pick<RequestEvent, "locals">): Response {
	const signedIn = locals.session && locals.user && !locals.moderated
	return new Response(null, {
		headers: {
			"cache-control": "private, no-store",
			location: signedIn ? "/studio/places" : "/studio/login",
		},
		status: 303,
	})
}
