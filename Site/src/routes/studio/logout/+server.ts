import { redirect } from "@sveltejs/kit"
import { cookieName } from "#lib/server/auth.ts"
import { invalidateSession } from "#lib/server/db/sessions.ts"
import { mobilePost } from "#lib/server/mobileSession.ts"
import type { RequestEvent } from "./$types"

export async function POST(event: RequestEvent): Promise<Response> {
	if (!mobilePost(event)) return new Response(null, { status: 403 })
	if (event.locals.session) await invalidateSession(event.locals.session)
	event.cookies.delete(cookieName, { path: "/" })
	redirect(303, "/studio/login")
}
