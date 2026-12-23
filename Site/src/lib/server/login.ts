import { type } from "arktype"
import { findLoginUser } from "#lib/server/db/accounts.ts"
import { verifyPassword } from "#lib/server/password.ts"
import { ratelimited } from "#lib/server/ratelimit.ts"
import type { RecordId } from "#lib/server/surreal.ts"
import { usernameTest } from "#lib/typeTests.ts"

export const loginSchema = type({
	_password: "1 <= string <= 6969",
	username: usernameTest,
})

interface LoginUser {
	/** The hash the password was checked against, for createSession. */
	hashedPassword: string
	id: RecordId<"user">
	locale?: string | null
	permissionLevel: number
	username: string
}

// The website and the mobile client share this limit. It only counts by address, since a limit by username would let anyone lock a user out of their account.
export async function authenticate(
	{ username, _password }: typeof loginSchema.infer,
	getClientAddress: () => string
): Promise<LoginUser | "limited" | "invalid"> {
	if (ratelimited("login", getClientAddress, 300, 10)) return "limited"

	const user = await findLoginUser(username)
	// Always run the password check, including its dummy hash for an unknown account.
	const valid = await verifyPassword(_password, user?.hashedPassword)
	if (!user || !valid) return "invalid"

	return user
}
