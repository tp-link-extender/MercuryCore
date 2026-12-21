import { numericUserId } from "#lib/server/numericUserId.ts"
import type { RequestEvent } from "./$types"

export function GET({ locals }: Pick<RequestEvent, "locals">): Response {
	const id =
		locals.session && locals.user && !locals.moderated
			? numericUserId(locals.user.id)
			: 0
	return new Response(String(id), {
		headers: {
			"cache-control": "private, no-store",
			"content-type": "text/plain; charset=utf-8",
		},
	})
}
