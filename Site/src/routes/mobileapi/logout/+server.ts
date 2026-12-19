import { cookieName } from "#lib/server/auth.ts"
import { invalidateSession } from "#lib/server/db/sessions.ts"
import { mobilePost, mobileReply } from "#lib/server/mobileSession.ts"
import type { RequestEvent } from "./$types"

export async function POST(event: RequestEvent): Promise<Response> {
	if (!mobilePost(event))
		return mobileReply({ Status: "InvalidRequest" }, 403)
	if (event.locals.session) await invalidateSession(event.locals.session)
	event.cookies.delete(cookieName, { path: "/" })
	return mobileReply({ Status: "OK" })
}
