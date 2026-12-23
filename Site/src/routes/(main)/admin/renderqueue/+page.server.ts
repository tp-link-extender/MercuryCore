import { authorise } from "#lib/server/auth.ts"
import {
	expirePlaceRenders,
	renderCounts,
	renderQueueOf,
} from "#lib/server/db/renders.ts"
import { orbiterResponds } from "#lib/server/orbiter.ts"
import type { PageServerLoadEvent } from "./$types"

export async function load({ fetch: f, locals }: PageServerLoadEvent) {
	await authorise(locals, 3)
	await expirePlaceRenders()

	const [active, counts, queue] = await Promise.all([
		orbiterResponds(f),
		renderCounts(),
		renderQueueOf(),
	])

	return { active, counts, queue }
}
