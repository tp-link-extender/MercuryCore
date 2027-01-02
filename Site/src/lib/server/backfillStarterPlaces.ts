import { rm } from "node:fs/promises"
import { placeInventory } from "economy/api"
import { User } from "economy/types"
import {
	reserveExistingStarter,
	type StarterCandidate,
	skipStarterPlace,
	starterCandidates,
} from "./db/accounts.ts"
import { toRawId } from "./recordId.ts"
import { grantStarterPlace } from "./starterPlace.ts"

async function backfillMember(member: StarterCandidate): Promise<boolean> {
	const user = new User(toRawId(member.id.id))
	const inventory = await placeInventory(fetch, user, true)
	if (!inventory.ok) return false

	const pending = member.pendingStarterPlace
	const { ids } = inventory.value
	if (ids.length && (!pending || !ids.includes(Number(pending.id)))) {
		const discarded = await skipStarterPlace(member)
		if (discarded && pending)
			await rm(`../data/places/${Number(pending.id)}`, { force: true })
		return true
	}

	// Reuse the same ID after a lost acknowledgement or an interrupted migration.
	const place = pending ?? (await reserveExistingStarter(member))?.place
	return !place || grantStarterPlace(fetch, member.id, place)
}

/** Process a bounded batch at a time and stop once every account has been checked. */
export function startStarterPlaceBackfill(): () => void {
	let stopped = false
	let timer: ReturnType<typeof setTimeout> | undefined

	async function batch(): Promise<void> {
		let delay = 1000
		try {
			const members = await starterCandidates()
			if (!members) return
			if (!members.length) {
				console.log(
					"Starter place migration completed (stuff:starterPlacesV1)"
				)
				return
			}
			for (const member of members) {
				if (stopped) return
				if (!(await backfillMember(member))) {
					console.warn(
						"Starter place migration will retry",
						member.id
					)
					delay = 30_000
				}
			}
		} catch (error) {
			console.error("Starter place backfill failed", error)
			delay = 30_000
		}
		if (!stopped) {
			timer = setTimeout(batch, delay)
			timer.unref()
		}
	}

	queueMicrotask(batch)
	return () => {
		stopped = true
		clearTimeout(timer)
	}
}
