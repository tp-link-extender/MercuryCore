import { closeTrades, trades } from "economy/api"
import { User } from "economy/types"
import { tradeBans } from "#lib/server/db/trades.ts"

// An unban must never revive an offer. Recover missed closures without touching newer offers.
export async function closeBannedTrades(
	f: typeof fetch,
	earliest: Map<string, number>
): Promise<"clear" | "closed" | "failed"> {
	if (earliest.size === 0) return "clear"
	const bans = await tradeBans(
		[...earliest.keys()],
		Math.min(...earliest.values())
	)
	const cutoffs = new Map<string, number>()
	for (const { userId, active, time } of bans) {
		const previous = cutoffs.get(userId)
		if (active) cutoffs.set(userId, 0)
		else if (
			previous !== 0 &&
			time.getTime() >= (earliest.get(userId) ?? Number.POSITIVE_INFINITY)
		)
			cutoffs.set(userId, Math.max(previous ?? 0, time.getTime()))
	}
	if (cutoffs.size === 0) return "clear"
	for (const [id, through] of cutoffs)
		if (!(await closeTrades(f, new User(id), through))) return "failed"
	return "closed"
}

export async function currentTrades(
	f: typeof fetch,
	actor: User
): ReturnType<typeof trades> {
	const result = await trades(f, actor)
	if (!result.ok) return result
	const earliest = new Map<string, number>()
	for (const trade of result.value.Trades) {
		if (trade.Status !== "pending") continue
		for (const id of [trade.Sender, trade.Recipient])
			earliest.set(
				id,
				Math.min(
					earliest.get(id) ?? Number.POSITIVE_INFINITY,
					trade.Created
				)
			)
	}
	const status = await closeBannedTrades(f, earliest)
	if (status === "failed") return { ok: false }
	return status === "closed" ? trades(f, actor) : result
}
