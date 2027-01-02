import { bearerMatches } from "#lib/server/bearer.ts"
import {
	claimPlayingSession,
	closeChannel,
	consumeJoinSession,
	renewChannel,
} from "#lib/server/db/playing.ts"
import { numericUserId } from "#lib/server/numericUserId.ts"
import { isTicket } from "#lib/server/ticketList.ts"
import { ORBITER_KEY } from "$app/env/private"
import type { RequestEvent } from "./$types"

const headers = { "Cache-Control": "no-store" }
const denied = (): Response => new Response("NO", { headers, status: 403 })

/** Authenticated Orbiter traffic only. The Launcher never receives a host credential. */
export async function POST({ request }: RequestEvent): Promise<Response> {
	if (!bearerMatches(request, ORBITER_KEY, "ORBITER_KEY")) return denied()

	const field = (name: string): string =>
		request.headers.get(`X-Mercury-${name}`) ?? ""
	const action = field("Action")
	const connection = field("Connection")
	const year = Number(field("Year"))
	if (!/^[a-f0-9]{32}$/.test(connection)) return denied()

	if (action === "claim") {
		const code = field("Code")
		const port = Number(field("Port"))
		if (
			!/^[a-z0-9]{20}$/.test(code) ||
			!Number.isInteger(port) ||
			port < 1 ||
			port > 65535 ||
			(year !== 2013 && year !== 2016)
		)
			return denied()
		const result = await claimPlayingSession(
			code,
			year,
			connection,
			port,
			field("Mobile") === "1"
		)
		if (!result || result === "full") return denied()
		return Response.json(
			{
				account: result.user.id,
				placeId: result.place.id,
				session: result.session,
				userId: numericUserId(result.user.id),
				username: result.user.username,
			},
			{ headers }
		)
	}

	const session = field("Session")
	const launch = field("Store-Launch")
	const placeId = Number(field("Place"))
	if (
		!isTicket(session) ||
		!/^[a-f0-9]{32}$/.test(launch) ||
		!Number.isSafeInteger(placeId) ||
		placeId < 1
	)
		return denied()
	const channel = { connection, launch, placeId, session }

	if (action === "close") await closeChannel(channel)
	else if (action === "renew" || action === "confirm") {
		if (!(await renewChannel(channel, action))) return denied()
	} else if (action === "admit") {
		const account = field("Account")
		const username = field("Username")
		if (
			!isTicket(account) ||
			!/^[A-Za-z0-9_]{3,21}$/.test(username) ||
			(year !== 2013 && year !== 2016)
		)
			return denied()
		if (
			!(await consumeJoinSession({ ...channel, account, username, year }))
		)
			return denied()
	} else return denied()
	return new Response("OK", { headers })
}
