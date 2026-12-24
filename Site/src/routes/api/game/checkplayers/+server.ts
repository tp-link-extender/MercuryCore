import { ticketsToRemove } from "#lib/server/db/playing.ts"
import { fromGameserver } from "#lib/server/gameserverAuth.ts"
import { readTickets } from "#lib/server/ticketList.ts"
import type { RequestEvent } from "./$types"

const respond = (body: string, status = 200): Response =>
	new Response(body, {
		headers: {
			"Cache-Control": "no-store",
			"Content-Type": "text/plain; charset=utf-8",
		},
		status,
	})

/**
 * Tells a gameserver which of the players it has admitted it should remove, as they have been moderated or are now playing with another ticket.
 * It sends their tickets, and gets back "OK" followed by a line for each ticket to remove.
 */
export async function POST({ request, url }: RequestEvent) {
	const placeId = Number(url.searchParams.get("placeId"))
	if (!Number.isSafeInteger(placeId) || placeId < 1) return respond("NO", 400)

	if (!(await fromGameserver(request, url, placeId)))
		return respond("NO", 403)

	const tickets = await readTickets(request)
	if (!tickets) return respond("NO", 400)

	const remove =
		tickets.length > 0 ? await ticketsToRemove(placeId, tickets) : []
	return respond(["OK", ...remove].join("\n"))
}
