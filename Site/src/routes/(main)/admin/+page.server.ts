import os from "node:os"
import { authorise } from "#lib/server/auth.ts"
import { assetCounts, onlineUsers } from "#lib/server/db/statistics.ts"
import type { PageServerLoadEvent } from "./$types"

// Admin pages on the site require a user to have at least permissionLevel 3
// Remember to do this for every admin page: authentication is done at the hooks level, authorisation is not
export async function load({ locals }: PageServerLoadEvent) {
	await authorise(locals, 3)

	const [online, assets] = await Promise.all([onlineUsers(), assetCounts()])

	return {
		assets,
		freemem: os.freemem(), // because can't do os on clientside
		online,
		totalmem: os.totalmem(),
	}
}
