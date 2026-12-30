import { dbQuery } from "#lib/server/db/query.ts"
import { type PlaceIconRow, withPlaceIconVersions } from "#lib/server/images.ts"
import type { RecordId } from "#lib/server/surreal.ts"
import activityQuery from "./feed/activity.surql"
import homeQuery from "./feed/home.surql"
import type { PreviewPost } from "./forums.ts"
import type { UserWithNote } from "./social.ts"

interface HomePlace {
	clientVersion: number
	iconVersion: string
	id: number
	lastPlayed: Date
	mobileEnabled: boolean
	name: string
}

interface FeedPost extends PreviewPost {
	created: Date
	replies: number
}

interface HomeTopic extends PreviewPost {
	category: string
	replies: number
}

interface Activity {
	feed: FeedPost[]
	hasMore: boolean
}

interface Friends {
	friendCount: number
	friends: UserWithNote[]
}

const pageSize = 10

export async function activityOf(
	user: RecordId<"user">,
	oldest: boolean,
	after?: RecordId<"comment">
): Promise<Activity> {
	const [posts] = await dbQuery<[FeedPost[]]>(activityQuery, {
		after,
		limit: pageSize + 1,
		oldest,
		user,
	})
	return { feed: posts.slice(0, pageSize), hasMore: posts.length > pageSize }
}

export async function homeOf(
	user: RecordId<"user">,
	includeModerated: boolean,
	forum: boolean
): Promise<Friends & { places: HomePlace[]; topics: HomeTopic[] }> {
	const [rows, friends, topics] = await dbQuery<
		[PlaceIconRow<HomePlace>[], Friends, HomeTopic[]]
	>(homeQuery, { forum, includeModerated, user })
	return { ...friends, places: await withPlaceIconVersions(rows), topics }
}
