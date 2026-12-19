import {
	mobileReply,
	mobileUser,
	mobileUserInfo,
} from "#lib/server/mobileSession.ts"
import type { RequestEvent } from "./$types"

export async function GET({ locals, fetch }: RequestEvent): Promise<Response> {
	const user = mobileUser(locals)
	if (user instanceof Response) return user
	const { id, username } = user
	return mobileReply(await mobileUserInfo(fetch, id, username))
}
