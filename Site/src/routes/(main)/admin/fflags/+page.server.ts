import { authorise } from "#lib/server/auth.ts"
import { loadFlags } from "#lib/server/fflags.ts"
import type { PageServerLoadEvent } from "./$types"

export async function load({ locals }: PageServerLoadEvent) {
	await authorise(locals, 5)

	const flags = await loadFlags()
	return { flags: Object.entries(flags) }
}
