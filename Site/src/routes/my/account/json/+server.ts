import { profileOf } from "#lib/server/db/accounts.ts"
import { mobileReply, mobileUser } from "#lib/server/mobileSession.ts"
import type { RequestEvent } from "./$types"

export async function GET({ locals }: RequestEvent): Promise<Response> {
	const user = mobileUser(locals)
	if (user instanceof Response) return user
	const profile = await profileOf(user.id)
	// Mercury has no verified age field. Use the client's more restrictive age bracket.
	return mobileReply({ AgeBracket: 1, UserEmail: profile?.email || null })
}
