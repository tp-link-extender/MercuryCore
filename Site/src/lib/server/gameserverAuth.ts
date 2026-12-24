import { bearerMatches } from "#lib/server/bearer.ts"
import constantTimeEqual from "#lib/server/constantTimeEqual.ts"
import { placeAccess } from "#lib/server/db/places.ts"
import { ORBITER_KEY } from "$app/env/private"

/** Whether a request about a place comes from the Orbiter, with its bearer key, or from the place's current gameserver, with the server ticket issued to it at launch. */
export async function fromGameserver(
	request: Request,
	url: URL,
	placeId: number
): Promise<boolean> {
	if (bearerMatches(request, ORBITER_KEY, "ORBITER_KEY")) return true

	const serverTicket = url.searchParams.get("serverTicket")
	if (!serverTicket) return false

	const access = await placeAccess(placeId)
	return !!access && constantTimeEqual(serverTicket, access.runtimeTicket)
}
