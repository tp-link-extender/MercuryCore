import { authorise } from "#lib/server/auth.ts"
import { adminUsers } from "#lib/server/db/accounts.ts"
import type { PageServerLoadEvent } from "./$types"

export async function load({ locals }: PageServerLoadEvent) {
	await authorise(locals, 5)

	const users = await adminUsers()

	return {
		users,
	}
}
