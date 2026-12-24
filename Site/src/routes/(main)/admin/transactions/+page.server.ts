import { error } from "@sveltejs/kit"
import { history } from "economy/api"
import { authorise } from "#lib/server/auth.ts"
import { economyConnFailedMessage, ownerData } from "#lib/server/economy.ts"
import type { PageServerLoadEvent } from "./$types"

export async function load({ fetch: f, locals }: PageServerLoadEvent) {
	await authorise(locals, 5)

	const transactions = await history(f, 100)
	if (!transactions.ok) error(500, economyConnFailedMessage())

	return {
		ownerData: await ownerData(transactions.value),
		transactions: transactions.value.map(t => t.Serialise()),
	}
}
