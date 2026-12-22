import { dbQuery } from "#lib/server/db/query.ts"
import { type PlaceIconRow, withPlaceIconVersions } from "#lib/server/images.ts"
import type { RecordId } from "#lib/server/surreal.ts"
import homeQuery from "./feed/home.surql"

export interface HomePlace {
	dislikeCount: number
	iconVersion: string
	id: number
	likeCount: number
	name: string
	playerCount: number
}

export interface FeedPost {
	author: BasicUser
	created: Date
	currentContent: string
	id: string
	// not counted yet, so always 0
	replies: number
	visibility: "Visible" | "Moderated" | "Deleted"
}

/**
 * Finds what the home page shows a user: the places to join, their friends, and the status feed.
 */
export async function homeOf(
	user: RecordId<"user">,
	includeModerated: boolean
): Promise<{
	feed: FeedPost[]
	friends: UserWithModeration[]
	places: HomePlace[]
}> {
	const [rows, friends, feed] = await dbQuery<
		[PlaceIconRow<HomePlace>[], UserWithModeration[], FeedPost[]]
	>(homeQuery, { includeModerated, user })
	return { feed, friends, places: await withPlaceIconVersions(rows) }
}
