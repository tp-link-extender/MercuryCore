import { consumeJoinSession, joinSessionOf } from "#lib/server/db/playing.ts"
import { fromGameserver } from "#lib/server/gameserverAuth.ts"
import { numericUserId } from "#lib/server/numericUserId.ts"
import { isTicket } from "#lib/server/ticketList.ts"
import type { RequestEvent } from "./$types"

const usernameRegex = /^[A-Za-z0-9_]{3,21}$/
const no = (status: number) =>
	new Response("NO", {
		headers: { "Cache-Control": "no-store" },
		status,
	})

/**
 * Lets a gameserver check a joining player against the claimed play ticket.
 * Accept the Orbiter bearer key or the credential issued to its current gameserver at launch.
 * A ticket can be accepted only once.
 */
export async function GET({ request, url }: RequestEvent) {
	const ticket = url.searchParams.get("ticket") ?? ""
	const username = url.searchParams.get("username") ?? ""
	const userId = Number(url.searchParams.get("userId"))
	const placeId = Number(url.searchParams.get("placeId"))

	if (
		!isTicket(ticket) ||
		!usernameRegex.test(username) ||
		!Number.isInteger(userId) ||
		!Number.isInteger(placeId) ||
		placeId < 1
	)
		return no(400)

	if (!(await fromGameserver(request, url, placeId))) return no(403)

	const session = await joinSessionOf(ticket)
	if (
		!session?.claimed ||
		!session.unused ||
		!session.fresh ||
		Number(session.placeId) !== placeId ||
		session.username !== username ||
		numericUserId(session.userId) !== userId
	)
		return no(403)

	if (
		!(await consumeJoinSession(
			ticket,
			url.searchParams.get("serverTicket"),
			request.headers.get("X-Mercury-Store-Launch")
		))
	)
		return no(409)

	return new Response("OK", {
		headers: { "Cache-Control": "no-store" },
	})
}
