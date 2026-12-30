import { dbQuery, dbQueryOne, txValue } from "#lib/server/db/query.ts"
import { Record, type RecordId } from "#lib/server/surreal.ts"
import claimQuery from "./playing/claim.surql"
import joinConsumeQuery from "./playing/joinConsume.surql"
import joinedUsersQuery from "./playing/joinedUsers.surql"
import joinInfoQuery from "./playing/joinInfo.surql"
import pingQuery from "./playing/ping.surql"
import startQuery from "./playing/start.surql"
import toRemoveQuery from "./playing/toRemove.surql"

let lastSlotChange: Promise<unknown> = Promise.resolve()

/** Runs changes to the sessions of a place one at a time, since they conflict and are only retried once. */
function inTurn<T>(change: () => Promise<T>): Promise<T> {
	const result = lastSlotChange.then(change)
	// A failed admission must reach its caller without blocking the next queued change.
	lastSlotChange = result.catch(() => undefined)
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
 * Starts a play session for a user, which deletes their other unclaimed tickets and tidies up the place's finished sessions.
 * @returns The ticket the client joins with.
 */
export async function startPlaying(
	place: RecordId<"place">,
	user: RecordId<"user">,
	privateTicket: string | null,
	mobile: boolean
): Promise<string | undefined> {
	const results = await inTurn(() =>
		dbQuery<string[][]>(startQuery, { mobile, place, privateTicket, user })
	)
	return txValue(results)?.at(0)
}

/**
 * Claims a client ticket, which works once and only shortly after it's created.
 * @returns The session the ticket was made for, "full" if the server has no slot for the user, or null if it's invalid, used or expired.
 */
export async function claimPlayingSession(
	ticket: string,
	mobile: boolean
): Promise<PlayingSession | "full" | null> {
	const results = await inTurn(() =>
		dbQuery<(PlayingSession | "full" | null)[]>(claimQuery, {
			mobile,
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
export async function consumeJoinSession(
	ticket: string,
	serverTicket: string | null,
	rccLaunch: string | null
): Promise<boolean> {
	const results = await inTurn(() =>
		dbQuery<unknown[][]>(joinConsumeQuery, {
			playing: Record("playing", ticket),
			rccLaunch,
			serverTicket,
		})
	)
	return (txValue(results)?.length ?? 0) > 0
}

/**
 * Records that the client with this ticket is still playing, unless the session has ended or its slot has been taken.
 * @returns Whether there is or was such a session.
 */
export async function pingClient(ticket: string): Promise<boolean> {
	const results = await dbQuery<boolean[]>(pingQuery, {
		ended: Record("playHistory", ticket),
		playing: Record("playing", ticket),
	})
	return txValue(results) ?? false
}

/** Finds which of the tickets a gameserver has admitted players with are of players it should now remove. */
export async function ticketsToRemove(
	placeId: number,
	tickets: string[]
): Promise<string[]> {
	const [remove] = await dbQuery<[string[]]>(toRemoveQuery, {
		ended: tickets.map(ticket => Record("playHistory", ticket)),
		place: Record("place", placeId),
		playing: tickets.map(ticket => Record("playing", ticket)),
	})
	return remove
}

type JoinedUser = Pick<PlayingSession["user"], "id" | "permissionLevel">

/** Returns current account permissions for active sessions validated by the game server. */
export async function joinedUsers(placeId: number): Promise<JoinedUser[]> {
	const [users] = await dbQuery<JoinedUser[][]>(joinedUsersQuery, {
		place: Record("place", placeId),
	})
	return users
}
