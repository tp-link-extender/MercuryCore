import { dbQuery, dbQueryOne, txValue } from "#lib/server/db/query.ts"
import { Record, type RecordId } from "#lib/server/surreal.ts"
import { createToken, hashToken } from "#lib/server/token.ts"
import createQuery from "./sessions/create.surql"
import deleteQuery from "./sessions/delete.surql"
import deleteUserQuery from "./sessions/deleteUser.surql"
import insertUserQuery from "./sessions/insertUser.surql"
import moderatedQuery from "./sessions/moderated.surql"
import seenQuery from "./sessions/seen.surql"
import validateQuery from "./sessions/validate.surql"

type SessionValidationResult =
	| { extended: boolean; session: string; user: SessionUser }
	| { extended: false; session: null; user: null }

const noSession = Object.freeze({ extended: false, session: null, user: null })

/**
 * Starts a session and replaces the previous token, if supplied, in the same transaction.
 * @param hashedPassword The password hash the user was checked against, or was just given. No session is started if it's no longer the user's current one.
 * @returns The session token, which is stored in the user's cookie, or undefined if the password has changed since.
 */
export async function createSession(
	user: RecordId<"user">,
	hashedPassword: string,
	previousToken: string | null = null
): Promise<string | undefined> {
	const token = createToken()
	const results = await dbQuery<boolean[]>(createQuery, {
		hash: hashToken(token),
		hashedPassword,
		previous: previousToken
			? Record("session", hashToken(previousToken))
			: null,
		user,
	})
	return txValue(results) ? token : undefined
}

/**
 * Checks a session token, extending it if it's close to expiring.
 * @returns The session, the user it belongs to and whether it was extended, or nulls if the session is missing or expired.
 */
export async function validateSession(
	token: string
): Promise<SessionValidationResult> {
	// The second-to-last statement's result (before COMMIT) is the session and user
	const results = await dbQuery<SessionValidationResult[]>(validateQuery, {
		sess: Record("session", hashToken(token)),
	})
	const res = txValue(results)
	if (!res?.session || !res.user) return noSession
	// The raw token is the cookie value; only its hash is stored
	return { extended: res.extended, session: token, user: res.user }
}

/** Checks the session behind a verified insertion proof without renewing it. */
export const studioInsertUser = (
	sessionId: string
): Promise<string | undefined> =>
	dbQueryOne<string>(insertUserQuery, { sess: Record("session", sessionId) })

export async function invalidateSession(token: string): Promise<void> {
	await dbQuery(deleteQuery, {
		sess: Record("session", hashToken(token)),
	})
}

export async function invalidateAllSessions(user: string): Promise<void> {
	await dbQuery(deleteUserQuery, { user: Record("user", user) })
}

/** Records that a user was seen, which writes their last online time. */
export async function recordSeen(user: string): Promise<void> {
	await dbQuery(seenQuery, { user: Record("user", user) })
}

/**
 * Finds whether a user has an active moderation. This only reads, so it can run on requests that shouldn't count as the user being seen.
 * @returns Whether the user is moderated.
 */
export async function isModerated(user: string): Promise<boolean> {
	const [moderated] = await dbQuery<boolean[]>(moderatedQuery, {
		user: Record("user", user),
	})
	return moderated
}
