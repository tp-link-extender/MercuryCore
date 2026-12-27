import { supportsLimited } from "#lib/limited.ts"
import { dbQuery, dbQueryOne } from "#lib/server/db/query.ts"
import { Record } from "#lib/server/surreal.ts"
import assetsQuery from "./tradeAssets.surql"
import bansQuery from "./tradeBans.surql"
import userQuery from "./tradeUser.surql"

interface Row {
	id: number
	name: string
	originalPrice: number
	type: number
}

export const tradeUser = (
	id: string
): Promise<{ id: string; username: string } | undefined> =>
	dbQueryOne(userQuery, { user: Record("user", id) })

interface TradeBan {
	active: boolean
	time: Date
	userId: string
}

export async function tradeBans(
	ids: string[],
	since: number
): Promise<TradeBan[]> {
	const [bans] = await dbQuery<[TradeBan[]]>(bansQuery, {
		since: new Date(since),
		users: ids.map(id => Record("user", id)),
	})
	return bans
}

export async function tradeAssets(ids: number[]): Promise<Row[]> {
	if (ids.length === 0) return []
	const [rows] = await dbQuery<[Row[]]>(assetsQuery, {
		assets: [...new Set(ids)].map(id => Record("asset", id)),
	})
	return rows.filter(row => supportsLimited(row.type))
}
