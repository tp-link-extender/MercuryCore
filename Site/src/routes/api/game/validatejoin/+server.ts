import { bearerMatches } from "#lib/server/bearer.ts"
import constantTimeEqual from "#lib/server/constantTimeEqual.ts"
import { placeAccess } from "#lib/server/db/places.ts"
import { consumeJoinSession, joinSessionOf } from "#lib/server/db/playing.ts"
import { numericUserId } from "#lib/server/numericUserId.ts"
import { ORBITER_KEY } from "$app/env/private"
import type { RequestEvent } from "./$types"

const ticketRegex = /^[A-Za-z0-9_-]{1,64}$/
const usernameRegex = /^[A-Za-z0-9_]{3,21}$/
const no = (status: number) =>
	new Response("NO", {
		headers: { "Cache-Control": "no-store" },
		status,
	})

/**
 * Lets a gameserver check a joining player against the claimed play ticket.
 * The Orbiter calls this with the shared bearer key; a selfhosted gameserver calls it with the place's server ticket.
 * A ticket can be accepted only once.
 */
export async function GET({ request, url }: RequestEvent) {
	const ticket = url.searchParams.get("ticket") ?? ""
	const username = url.searchParams.get("username") ?? ""
	const userId = Number(url.searchParams.get("userId"))
	const placeId = Number(url.searchParams.get("placeId"))

	if (
		!ticketRegex.test(ticket) ||
		!usernameRegex.test(username) ||
		!Number.isInteger(userId) ||
		!Number.isInteger(placeId) ||
		placeId < 1
	)
		return no(400)

	const fromOrbiter = bearerMatches(request, ORBITER_KEY, "ORBITER_KEY")
	if (!fromOrbiter) {
		const serverTicket = url.searchParams.get("serverTicket")
		if (!serverTicket) return no(403)

		const access = await placeAccess(placeId)
		if (!access || !constantTimeEqual(serverTicket, access.serverTicket))
			return no(403)
	}

	const session = await joinSessionOf(ticket)
	if (
		!session ||
		!session.claimed ||
		!session.unused ||
		!session.fresh ||
		Number(session.placeId) !== placeId ||
		session.username !== username ||
		numericUserId(session.userId) !== userId
	)
		return no(403)

	if (!(await consumeJoinSession(ticket))) return no(409)

	return new Response("OK", {
		headers: { "Cache-Control": "no-store" },
	})
}
