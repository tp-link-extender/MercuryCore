import { authorise } from "#lib/server/auth.ts"
import { listGameservers } from "#lib/server/orbiter.ts"
import type { PageServerLoadEvent } from "./$types"

export async function load({ fetch: f, locals }: PageServerLoadEvent) {
	await authorise(locals, 5)

	// An unreachable Orbiter is shown on the page, rather than failing the whole page
	const gameservers = await listGameservers(f)

	return {
		gameservers: gameservers.ok ? gameservers.value : [],
		orbiterReachable: gameservers.ok,
	}
}
