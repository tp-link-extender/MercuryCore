import { dbQuery, dbQueryOne, txValue } from "#lib/server/db/query.ts"
import { Record } from "#lib/server/surreal.ts"
import claimQuery from "./playing/claim.surql"
import joinConsumeQuery from "./playing/joinConsume.surql"
import joinInfoQuery from "./playing/joinInfo.surql"
import pingQuery from "./playing/ping.surql"

export interface PlayingSession {
	place: {
		dedicated: boolean
		id: number
		serverAddress: string
		serverPort: number
	}
	user: {
		id: string
		permissionLevel: number
		username: string
	}
}

/**
 * Claims a client ticket, which works once and only shortly after it's created.
 * @returns The session the ticket was made for, or null if it's invalid, used or expired.
 */
export async function claimPlayingSession(
	ticket: string
): Promise<PlayingSession | null> {
	const results = await dbQuery<(PlayingSession | null)[]>(claimQuery, {
		playing: Record("playing", ticket),
	})
	return txValue(results) ?? null
}

/** A claimed play session as the gameserver join check sees it. */
export interface JoinSession {
	claimed: boolean
	fresh: boolean
	placeId: number | string
	unused: boolean
	userId: string
	username: string
}

/** Finds the join details of a play ticket, or undefined if there is no such session. */
export function joinSessionOf(
	ticket: string
): Promise<JoinSession | undefined> {
	return dbQueryOne<JoinSession>(joinInfoQuery, {
		playing: Record("playing", ticket),
	})
}

/** Marks a join ticket as used by a gameserver. Returns whether this call consumed it. */
export async function consumeJoinSession(ticket: string): Promise<boolean> {
	const results = await dbQuery<unknown[][]>(joinConsumeQuery, {
		playing: Record("playing", ticket),
	})
	return (results[0]?.length ?? 0) > 0
}

/** Records that the client with this ticket is still playing. */
export async function pingClient(ticket: string): Promise<void> {
	await dbQuery(pingQuery, { playing: Record("playing", ticket) })
}
