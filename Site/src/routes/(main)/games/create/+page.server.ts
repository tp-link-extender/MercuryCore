import { authorise } from "#lib/server/auth.ts"
import { placeAvailability } from "#lib/server/placeLimit.ts"
import type { PageServerLoadEvent } from "./$types"

export async function load({ fetch: f, locals }: PageServerLoadEvent) {
	const { user } = await authorise(locals)
	const { issue } = await placeAvailability(f, user)
	return { creationIssue: issue }
}
