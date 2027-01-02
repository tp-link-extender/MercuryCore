import { dbQuery, dbQueryOne, txValue } from "#lib/server/db/query.ts"
import { deliverRevocations } from "#lib/server/db/revocations.ts"
import { Record, type RecordId } from "#lib/server/surreal.ts"
import claimQuery from "./playing/claim.surql"
import closeQuery from "./playing/close.surql"
import configQuery from "./playing/config.surql"
import joinConsumeQuery from "./playing/joinConsume.surql"
import joinedUsersQuery from "./playing/joinedUsers.surql"
import joinInfoQuery from "./playing/joinInfo.surql"
import leaseQuery from "./playing/lease.surql"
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
	session: string
	user: {
		id: string
		permissionLevel: number
		username: string
	}
}

/**
 * Starts a play session for a user, which deletes their other unclaimed tickets and tidies up the place's finished sessions.
 * @returns The launch code, or undefined if the account has an active moderation.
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
	code: string,
	year: number,
	connection: string,
	clientPort: number,
	mobile = false
): Promise<PlayingSession | "full" | null> {
	const results = await inTurn(() =>
		dbQuery<(PlayingSession | "full" | null)[]>(claimQuery, {
			clientPort,
			code,
			connection,
			mobile,
			year,
		})
	)
	deliverRevocations().catch(() =>
		console.warn("Could not deliver player removals")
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

export interface Channel {
	connection: string
	launch: string
	placeId: number
	session: string
}

export interface Admission extends Channel {
	account: string
	username: string
	year: number
}

const channelBindings = (channel: Channel) => ({
	connection: channel.connection,
	launch: channel.launch,
	place: Record("place", channel.placeId),
	playing: Record("playing", channel.session),
})

export async function consumeJoinSession(
	admission: Admission
): Promise<boolean> {
	const results = await inTurn(() =>
		dbQuery<unknown[][]>(joinConsumeQuery, {
			...channelBindings(admission),
			account: Record("user", admission.account),
			username: admission.username,
			year: admission.year,
		})
	)
	return txValue(results)?.length === 1
}

export async function renewChannel(
	channel: Channel,
	action: "renew" | "confirm"
): Promise<boolean> {
	const results = await dbQuery<unknown[][]>(leaseQuery, {
		...channelBindings(channel),
		confirm: action === "confirm",
	})
	return txValue(results)?.length === 1
}

export async function closeChannel(channel: Channel): Promise<void> {
	await dbQuery(closeQuery, channelBindings(channel))
}

export async function issueConfig(
	session: string,
	year: number
): Promise<(PlayingSession & { clientPort: number }) | null> {
	const results = await dbQuery<
		((PlayingSession & { clientPort: number }) | null)[]
	>(configQuery, {
		playing: Record("playing", session),
		year,
	})
	return txValue(results) ?? null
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
