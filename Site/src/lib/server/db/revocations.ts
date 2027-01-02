import { dbQuery } from "#lib/server/db/query.ts"
import { revokePlayer } from "#lib/server/orbiter.ts"
import { Record } from "#lib/server/surreal.ts"
import acknowledgeQuery from "./playing/acknowledge.surql"
import revocationsQuery from "./playing/revocations.surql"

export interface Revocation {
	connection: string
	launchHash: string
	placeId: number
	session: string
}

/** The Site retries unacknowledged removals independently of the request that ended play. */
export async function sendRevocations(pending: Revocation[]): Promise<void> {
	await Promise.allSettled(
		pending.map(async notice => {
			if (await revokePlayer(notice))
				await dbQuery(acknowledgeQuery, {
					connection: notice.connection,
					notice: Record("playRevocation", notice.session),
				})
		})
	)
}

let running = false

/** Safe to run on multiple workers. Only an acknowledgement for the same connection clears the notice. */
export async function deliverRevocations(): Promise<void> {
	if (running) return
	running = true
	try {
		const [pending] = await dbQuery<[Revocation[]]>(revocationsQuery)
		await sendRevocations(pending)
	} catch {
		console.warn("Could not read pending player removals")
	} finally {
		running = false
	}
}
