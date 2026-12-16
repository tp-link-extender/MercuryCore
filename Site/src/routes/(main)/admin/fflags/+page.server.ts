import { authorise } from "#lib/server/auth.ts"
import { readFlags, settingsPath } from "#lib/server/fflags.ts"
import type { PageServerLoadEvent } from "./$types"

export async function load({ locals }: PageServerLoadEvent) {
	await authorise(locals, 5)

	const flags = await readFlags(settingsPath)
	return { flags: Object.entries(flags) }
}
