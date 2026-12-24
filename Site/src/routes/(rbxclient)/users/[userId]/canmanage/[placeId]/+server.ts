import { Place } from "economy/types"
import { positiveInt } from "#lib/paramTests.ts"
import { joinedUsers } from "#lib/server/db/playing.ts"
import { ownsItem } from "#lib/server/economy.ts"
import { numericUserId } from "#lib/server/numericUserId.ts"
import { ratelimited } from "#lib/server/ratelimit.ts"
import type { RequestEvent } from "./$types"

const reply = (CanManage: boolean, status = 200): Response =>
	Response.json(
		{ CanManage, Success: status === 200 },
		{ headers: { "Cache-Control": "no-store" }, status }
	)

/** The 2016 console and game server both check the player's numeric ID without a browser session. */
export async function GET({
	fetch: f,
	getClientAddress,
	params,
}: RequestEvent): Promise<Response> {
	const userId = positiveInt(params.userId, 2147483647)
	const placeId = positiveInt(params.placeId, 2147483647)
	if (!userId || !placeId) return reply(false, 400)
	if (ratelimited("canManage", getClientAddress, 60, 600))
		return reply(false, 429)

	try {
		// Numeric IDs can collide. Only authorise a single matching account.
		const players = await joinedUsers(placeId)
		const matches = players.filter(
			player => numericUserId(player.id) === userId
		)
		if (matches.length !== 1) return reply(false)
		const player = matches[0]
		if (player.permissionLevel >= 4) return reply(true)
		const owns = await ownsItem(f, player.id, new Place(placeId))
		return owns.ok ? reply(owns.value) : reply(false, 503)
	} catch (err) {
		console.error("Failed to check console access", err)
		return reply(false, 500)
	}
}
