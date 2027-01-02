import {
	type Bindings,
	dbQuery,
	dbQueryOne,
	txValue,
} from "#lib/server/db/query.ts"
import { reserveBaseplate } from "#lib/server/placeFile.ts"
import { Record, type RecordId } from "#lib/server/surreal.ts"
import adminPasswordQuery from "./accounts/adminPassword.surql"
import adminUsersQuery from "./accounts/adminUsers.surql"
import changePasswordQuery from "./accounts/changePassword.surql"
import createInitialQuery from "./accounts/createInitial.surql"
import createUserQuery from "./accounts/createUser.surql"
import finishStarterQuery from "./accounts/finishStarter.surql"
import localeQuery from "./accounts/locale.surql"
import loginQuery from "./accounts/login.surql"
import passwordQuery from "./accounts/password.surql"
import profileQuery from "./accounts/profile.surql"
import recoveryQuery from "./accounts/recovery.surql"
import recoveryCheckQuery from "./accounts/recoveryCheck.surql"
import recoveryConsumeQuery from "./accounts/recoveryConsume.surql"
import registeredQuery from "./accounts/registered.surql"
import regKeyCheckQuery from "./accounts/regKeyCheck.surql"
import reserveStarterQuery from "./accounts/reserveStarter.surql"
import resetQuery from "./accounts/reset.surql"
import setCssQuery from "./accounts/setCss.surql"
import skipStarterQuery from "./accounts/skipStarter.surql"
import starterCandidatesQuery from "./accounts/starterCandidates.surql"
import updateProfileQuery from "./accounts/updateProfile.surql"

export interface Profile {
	description: string | null
	// masked, as only the domain of the address is shown
	email: string
}

/**
 * Finds the account details that only the settings page shows, which the session doesn't carry.
 * @returns The profile, or undefined if there is no such user.
 */
export async function profileOf(id: string): Promise<Profile | undefined> {
	const [profile] = await dbQuery<Profile[]>(profileQuery, {
		user: Record("user", id),
	})
	// FROM ONLY gives null for a missing user, which is returned as undefined
	return profile ?? undefined
}

/**
 * Finds the id and password hash of the user with this username, for logging in.
 * @returns The user, or undefined if there is no such user.
 */
export function findLoginUser(username: string): Promise<
	| {
			id: RecordId<"user">
			hashedPassword: string
			permissionLevel: number
			username: string
			locale?: string | null
	  }
	| undefined
> {
	return dbQueryOne(loginQuery, { username })
}

/** Finds whether any account has been registered yet. */
export async function accountRegistered(): Promise<boolean> {
	const [registered] = await dbQuery<boolean[]>(registeredQuery)
	return registered
}

/**
 * Finds how many uses a registration key has left.
 * @returns The key's uses, or undefined if the key is unknown, expired or missing.
 */
export function regKeyUsesLeft(
	key: RecordId<"regKey">
): Promise<{ usesLeft: number } | undefined> {
	return dbQueryOne(regKeyCheckQuery, { key })
}

export interface Registration {
	place: RecordId<"place">
	user: RecordId<"user">
}

async function reserveStarterPlace(
	query: string,
	bindings: Bindings & { username: string }
): Promise<Registration | undefined> {
	return reserveBaseplate("2013", async id => {
		const place = Record("place", id)
		const results = await dbQuery<RecordId<"user">[]>(query, {
			...bindings,
			settings: {
				clientVersion: 2013,
				maxPlayers: 10,
				name: `${bindings.username}'s place`,
				privateServer: true,
			},
			starterPlace: place,
		})
		const user = txValue(results)
		if (user) return { place, user }
	})
}

export async function finishStarterPlace(
	user: RecordId<"user">,
	place: RecordId<"place">
): Promise<void> {
	await dbQuery(finishStarterQuery, { place, user })
}

export interface StarterCandidate {
	id: RecordId<"user">
	pendingStarterPlace?: RecordId<"place">
	username: string
}

/** An empty batch marks completion. Subsequent starts return NONE without reading users. */
export async function starterCandidates(): Promise<
	StarterCandidate[] | undefined
> {
	const [rows] = await dbQuery<[StarterCandidate[] | undefined]>(
		starterCandidatesQuery
	)
	return rows
}

export const reserveExistingStarter = (
	member: StarterCandidate
): Promise<Registration | undefined> =>
	reserveStarterPlace(reserveStarterQuery, {
		user: member.id,
		username: member.username,
	})

/** Discard only a matching reservation if a purchase won the race with the grant. */
export async function skipStarterPlace(
	member: StarterCandidate
): Promise<boolean> {
	const results = await dbQuery<boolean[]>(skipStarterQuery, {
		place: member.pendingStarterPlace,
		user: member.id,
	})
	return txValue(results) === true
}

export interface NewUser {
	bodyColours: { [_: string]: number }
	email?: string
	hashedPassword: string
	key?: RecordId<"regKey">
	locale: string
	permissionLevel?: number
	username: string
}

/**
 * Creates a user, using up a use of their registration key if they have one.
 * @returns The account and its reserved place, or undefined if the key had no uses left.
 */
export async function createUser(
	user: NewUser
): Promise<Registration | undefined> {
	return reserveStarterPlace(createUserQuery, {
		bodyColours: user.bodyColours,
		email: user.email || "",
		hashedPassword: user.hashedPassword,
		key: user.key,
		locale: user.locale,
		permissionLevel: user.permissionLevel ?? 1,
		username: user.username,
	})
}

/**
 * Creates the first account, which is only allowed while no accounts exist.
 * @returns The account and its reserved place, or undefined if the transaction didn't create one.
 */
export async function createInitialAccount(user: {
	bodyColours: { [_: string]: number }
	hashedPassword: string
	locale: string
	username: string
}): Promise<Registration | undefined> {
	return reserveStarterPlace(createInitialQuery, user)
}

export interface RecoveryUser {
	/** The address on the account, which is where the link must be sent. */
	email: string
	id: RecordId<"user">
	locale?: string | null
}

/**
 * Creates a recovery token for the account with this email address. Its unexpired tokens stay valid, so nobody who knows the address can cancel a recovery in progress.
 * Nothing is stored if no account uses the address, so the caller can't tell whether it does.
 * @returns The account the token was issued for, or undefined if no account uses the address.
 */
export async function issueRecoveryToken(
	email: string,
	hash: string
): Promise<RecoveryUser | undefined> {
	const results = await dbQuery<RecoveryUser[]>(recoveryQuery, {
		email,
		hash,
	})
	return txValue(results)
}

/** Finds whether a recovery token is valid, without using it up. */
export async function recoveryTokenValid(hash: string): Promise<boolean> {
	const [valid] = await dbQuery<boolean[]>(recoveryCheckQuery, { hash })
	return valid
}

/**
 * Uses up a recovery token, so it can only be used once.
 * @returns The user the token was for, or undefined if it's invalid or expired.
 */
export async function consumeRecoveryToken(
	hash: string
): Promise<RecordId<"user"> | undefined> {
	const [user] = await dbQuery<(RecordId<"user"> | undefined)[]>(
		recoveryConsumeQuery,
		{ hash }
	)
	return user
}

/** Changes a user's password and logs them out everywhere, as whoever had the old password may still be signed in. */
export async function resetPassword(
	user: RecordId<"user">,
	hashedPassword: string
): Promise<void> {
	await dbQuery(resetQuery, { hashedPassword, user })
}

/**
 * Finds a user's password hash, to check the password they enter against.
 * Throws if there is no such user, which can't happen for a signed-in user.
 */
export async function passwordHashOf(id: string): Promise<string> {
	const user = await dbQueryOne<{ hashedPassword: string }>(passwordQuery, {
		user: Record("user", id),
	})
	if (!user) throw new Error(`User ${id} has no password`)
	return user.hashedPassword
}

/**
 * Changes a user's password and logs them out everywhere.
 * @param currentHash The password hash the user was checked against.
 * @returns Whether it was changed, which is false if the password has changed since the check.
 */
export async function changePassword(
	id: string,
	currentHash: string,
	hashedPassword: string
): Promise<boolean> {
	const results = await dbQuery<boolean[]>(changePasswordQuery, {
		currentHash,
		hashedPassword,
		user: Record("user", id),
	})
	return txValue(results) === true
}

export async function updateProfile(
	id: string,
	profile: { description?: string; theme?: number }
): Promise<void> {
	await dbQuery(updateProfileQuery, {
		description: profile.description,
		theme: profile.theme,
		user: Record("user", id),
	})
}

export async function setCss(id: string, css?: string): Promise<void> {
	await dbQuery(setCssQuery, { css, user: Record("user", id) })
}

export async function setUserLocale(id: string, locale: string): Promise<void> {
	await dbQuery(localeQuery, { locale, user: Record("user", id) })
}

interface AdminUser extends UserWithModeration {
	banned: boolean
}

/** Lists all accounts, including users whose profiles are hidden. */
export async function adminUsers(): Promise<AdminUser[]> {
	const [users] = await dbQuery<AdminUser[][]>(adminUsersQuery)
	return users
}

/**
 * Sets the password of the user with this username, and logs them out everywhere.
 * @returns Whether a user with this username was found.
 */
export async function setPasswordOf(
	username: string,
	hashedPassword: string
): Promise<boolean> {
	const results = await dbQuery<boolean[]>(adminPasswordQuery, {
		npassword: hashedPassword,
		username,
	})
	return txValue(results) === true
}
