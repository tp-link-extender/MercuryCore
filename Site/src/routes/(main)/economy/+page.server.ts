import { historyOwner } from "economy/api"
import { User } from "economy/types"
import { balanceDependency } from "#lib/balance.ts"
import { authorise } from "#lib/server/auth.ts"
import { ownerData } from "#lib/server/economy.ts"
import type { PageServerLoadEvent } from "./$types"

export async function load({ depends, fetch: f, locals }: PageServerLoadEvent) {
	const { user } = await authorise(locals)

	depends(balanceDependency)
	const transactions = await historyOwner(f, 100, new User(user.id))
	if (!transactions.ok)
		return {
			ownerData: { assets: {}, groups: {}, users: {} },
			transactions: undefined,
		}

	return {
		ownerData: await ownerData(transactions.value),
		transactions: transactions.value.map(t => t.Serialise()),
	}
}
