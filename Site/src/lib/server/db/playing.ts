import { dbQuery, dbQueryOne, txValue } from "#lib/server/db/query.ts"
import { Record } from "#lib/server/surreal.ts"
import claimQuery from "./playing/claim.surql"
import joinConsumeQuery from "./playing/joinConsume.surql"
import joinedUsersQuery from "./playing/joinedUsers.surql"
import joinInfoQuery from "./playing/joinInfo.surql"
import pingQuery from "./playing/ping.surql"

let lastSlotChange: Promise<unknown> = Promise.resolve()

/** Runs changes to who has a slot one at a time, since those for the same place conflict and are only retried once. */
function inTurn<T>(change: () => Promise<T>): Promise<T> {
	const result = lastSlotChange.then(change, change)
	lastSlotChange = result
	return result
}

export interface PlayingSession {
	place: {
		id: number
	}
	user: {
		id: string
		permissionLevel: number
		username: string
	}
}

/**
 * Claims a client ticket, which works once and only shortly after it's created.
 * @returns The session the ticket was made for, "full" if the server has no slot for the user, or null if it's invalid, used or expired.
 */
export async function claimPlayingSession(
	ticket: string
): Promise<PlayingSession | "full" | null> {
	const results = await inTurn(() =>
		dbQuery<(PlayingSession | "full" | null)[]>(claimQuery, {
			playing: Record("playing", ticket),
		})
	)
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

/** Marks a join ticket as used by a gameserver. Returns whether this call consumed it, which it doesn't if the server is full. */
export async function consumeJoinSession(ticket: string): Promise<boolean> {
	const results = await inTurn(() =>
		dbQuery<unknown[][]>(joinConsumeQuery, {
			playing: Record("playing", ticket),
		})
	)
	return (txValue(results)?.length ?? 0) > 0
}

type JoinedUser = Pick<PlayingSession["user"], "id" | "permissionLevel">

/** Returns current account permissions for active sessions validated by the game server. */
export async function joinedUsers(placeId: number): Promise<JoinedUser[]> {
	const [users] = await dbQuery<JoinedUser[][]>(joinedUsersQuery, {
		place: Record("place", placeId),
	})
	return users
}

/** Records that the client with this ticket is still playing. */
export async function pingClient(ticket: string): Promise<void> {
	await dbQuery(pingQuery, { playing: Record("playing", ticket) })
}
