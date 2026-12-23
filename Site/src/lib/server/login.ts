import { type } from "arktype"
import { findLoginUser } from "#lib/server/db/accounts.ts"
import { verifyPassword } from "#lib/server/password.ts"
import { ratelimited, ratelimitKey, resetLimit } from "#lib/server/ratelimit.ts"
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

// The website and the mobile client share both limits, including case variants of the same name.
export async function authenticate(
	{ username, _password }: typeof loginSchema.infer,
	getClientAddress: () => string
): Promise<LoginUser | "limited" | "invalid"> {
	const key = username.toLowerCase()
	if (
		ratelimited("login", getClientAddress, 300, 10) ||
		ratelimitKey("loginUser", key, 300, 10)
	)
		return "limited"

	const user = await findLoginUser(username)
	// Always run the password check, including its dummy hash for an unknown account.
	const valid = await verifyPassword(_password, user?.hashedPassword)
	if (!user || !valid) return "invalid"

	resetLimit("loginUser", key)
	return user
}
