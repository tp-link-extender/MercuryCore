import { dbQuery } from "#lib/server/db/query.ts"
import assetVisibilityQuery from "./statistics/assetVisibility.surql"
import countsQuery from "./statistics/counts.surql"
import onlineQuery from "./statistics/online.surql"

/** Counts the users, places, groups, assets, friendships, follows and comments, in that order. */
export const siteStatistics = (): Promise<number[]> =>
	dbQuery<number[]>(countsQuery)

export interface AssetCounts {
	approved: number
	denied: number
	pending: number
	total: number
}

/** Counts the users who are online or playing. */
export async function onlineUsers(): Promise<number> {
	const [online] = await dbQuery<number[]>(onlineQuery)
	return online ?? 0
}

/** Counts the assets by their review: approved is visible, denied is moderated, and pending is awaiting review. */
export async function assetCounts(): Promise<AssetCounts> {
	const [rows] =
		await dbQuery<{ total: number; visibility: string }[][]>(
			assetVisibilityQuery
		)
	const totalOf = (visibility: string): number =>
		rows.find(row => row.visibility === visibility)?.total ?? 0

	return {
		approved: totalOf("Visible"),
		denied: totalOf("Moderated"),
		pending: totalOf("Pending"),
		total: rows.reduce((sum, row) => sum + row.total, 0),
	}
}
