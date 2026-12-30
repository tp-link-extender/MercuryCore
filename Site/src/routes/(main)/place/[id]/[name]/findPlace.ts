import { error } from "@sveltejs/kit"
import { Place as EconPlace } from "economy/types"
import { m } from "#lib/paraglide/messages.js"
import { authorise } from "#lib/server/auth.ts"
import constantTimeEqual from "#lib/server/constantTimeEqual.ts"
import { placeFlagsOf } from "#lib/server/db/places.ts"
import { economyConnFailedMessage, ownsItem } from "#lib/server/economy.ts"
import { Record } from "#lib/server/surreal.ts"
import { getRequestEvent } from "$app/server"

/** Whether the ticket supplied by the client opens a private place. */
export const ticketMatches = (
	supplied: unknown,
	place: { privateTicket: string }
): boolean =>
	typeof supplied === "string" &&
	supplied !== "" &&
	constantTimeEqual(supplied, place.privateTicket)

/** Finds a place the current user may see, including staff access to private places. */
export async function findPlace(id: string, privateTicket: string) {
	const { fetch: f, locals } = getRequestEvent()
	const { user } = await authorise(locals)
	const placeId = Number(id)
	if (!Number.isSafeInteger(placeId)) error(404, m.place_not_found())

	const placeR = Record("place", placeId)
	const place = await placeFlagsOf(placeId)
	if (!place) error(404, m.place_not_found())

	const owns = await ownsItem(f, user.id, new EconPlace(placeId))
	if (!owns.ok) error(500, economyConnFailedMessage())

	if (
		user.permissionLevel < 3 &&
		!owns.value &&
		place.privateServer &&
		(place.joinsDisabled || !ticketMatches(privateTicket, place))
	)
		error(404, m.place_not_found())

	return { isOwner: owns.value, place, placeId, placeR, user }
}
