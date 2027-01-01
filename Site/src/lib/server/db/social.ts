import type { NoteSong } from "#lib/server/appleMusic.ts"
import { dbQuery, dbQueryOne } from "#lib/server/db/query.ts"
import { Record, type RecordId } from "#lib/server/surreal.ts"
import acceptExistingQuery from "./social/acceptExisting.surql"
import alreadyFriendsQuery from "./social/alreadyFriends.surql"
import cancelQuery from "./social/cancel.surql"
import declineQuery from "./social/decline.surql"
import findUserQuery from "./social/findUser.surql"
import followQuery from "./social/follow.surql"
import followersQuery from "./social/followers.surql"
import followingQuery from "./social/following.surql"
import friendsQuery from "./social/friends.surql"
import incomingQuery from "./social/incoming.surql"
import requestQuery from "./social/request.surql"
import requestCountQuery from "./social/requestCount.surql"
import requestsQuery from "./social/requests.surql"
import unfollowQuery from "./social/unfollow.surql"
import unfriendQuery from "./social/unfriend.surql"
import userPageQuery from "./social/userPage.surql"

/** Two users, the one acting and the one they act on. */
// A type alias gives the implicit index signature SurrealDB's bindings need
// oxlint-disable-next-line typescript/consistent-type-definitions
export type Pair = {
	user: RecordId<"user">
	user2: RecordId<"user">
}

/** What the notification an action sends is about, such as the acting user. */
export interface Notice {
	relativeId: string
}

export type Relation = "followers" | "following" | "friends"

export interface UserWithNote extends UserWithModeration {
	note?: { text: string; expires: Date; song?: NoteSong | null } | null
}

export interface UserPage extends UserWithNote {
	avatarModel?: boolean
	avatarRender?: string
	bannerPending: boolean
	bannerPlace?: { id: number; name: string }
	created: Date
	description: string | null
	follower: boolean
	followerCount: number
	following: boolean
	followingCount: number
	friendCount: number
	friendPreview: UserWithModeration[]
	friends: boolean
	groups: { id: string; memberCount: number; name: string }[]
	id: string
	incomingRequest: boolean
	moderation?: {
		moderator: string
		note: string
		timeEnds: Date
		type: string
	} | null
	outgoingRequest: boolean
	permissionLevel: number
	profileBanner?: string
	profileLayout?: string
}

const relationQueries = Object.freeze({
	followers: followersQuery,
	following: followingQuery,
	friends: friendsQuery,
})

const friendListPageSize = 50
const requestListQuery = `${requestsQuery}\n${requestCountQuery}`

/**
 * Finds the record of the user with this username.
 * @param includeModerated Whether to include warnings in the lookup.
 * @param accountsViewer The authenticated moderator who is viewing an inventory through Accounts.
 * @returns The user, or undefined if there is no such user.
 */
export async function userRecordOf(
	username: string,
	includeModerated: boolean,
	accountsViewer?: RecordId<"user">
): Promise<RecordId<"user"> | undefined> {
	const user = await dbQueryOne<{ id: string }>(findUserQuery, {
		accountsViewer,
		includeModerated,
		username,
	})
	return user ? Record("user", user.id) : undefined
}

/**
 * Finds the profile of a user, as seen by another user.
 * @returns The profile, or undefined if there is no such user.
 */
export function userPageOf(
	username: string,
	viewer: RecordId<"user">,
	includeModerated: boolean,
	accounts: boolean
): Promise<UserPage | undefined> {
	return dbQueryOne<UserPage>(userPageQuery, {
		accounts,
		includeModerated,
		user: viewer,
		username,
	})
}

/** Lists the users in a relation to this user, with how many there are. */
export async function relationOf(
	relation: Relation,
	user: RecordId<"user">,
	{
		includeModerated,
		search = "",
		offset = 0,
		pageSize = 500,
	}: {
		includeModerated: boolean
		search?: string
		offset?: number
		pageSize?: number
	}
): Promise<{ count: number; users: UserWithModeration[] }> {
	const [users, count] = await dbQuery<[UserWithModeration[], number]>(
		relationQueries[relation],
		{
			id: user,
			includeModerated,
			offset,
			pageSize,
			search: search.toLowerCase(),
		}
	)
	return { count, users }
}

export interface SocialPage {
	offset: number
	pages: number
	resultCount: number
	users: UserWithModeration[]
}

async function requestsOf(
	user: RecordId<"user">,
	offset: number,
	includeModerated: boolean
): Promise<{ count: number; users: UserWithModeration[] }> {
	const [users, count] = await dbQuery<[UserWithModeration[], number]>(
		requestListQuery,
		{ includeModerated, offset, pageSize: friendListPageSize, user }
	)
	return { count, users }
}

/** Lists a page of friends, followers, followed users, or incoming requests. */
export async function socialPageOf(
	tab: Relation | "requests",
	user: RecordId<"user">,
	page: number,
	search: string,
	includeModerated: boolean
): Promise<SocialPage> {
	const offset = (page - 1) * friendListPageSize
	const { count, users } =
		tab === "requests"
			? await requestsOf(user, offset, includeModerated)
			: await relationOf(tab, user, {
					includeModerated,
					offset,
					pageSize: friendListPageSize,
					search,
				})
	const pages = Math.max(1, Math.ceil(count / friendListPageSize))
	return { offset, pages, resultCount: count, users }
}

export async function requestCountOf(
	user: RecordId<"user">,
	includeModerated: boolean
): Promise<number> {
	const [count] = await dbQuery<[number]>(requestCountQuery, {
		includeModerated,
		user,
	})
	return count
}

export async function alreadyFriends(pair: Pair): Promise<boolean> {
	const [friends] = await dbQuery<boolean[]>(alreadyFriendsQuery, pair)
	return friends
}

/** Finds whether user2 has sent user a friend request. */
export async function hasIncomingRequest(pair: Pair): Promise<boolean> {
	const [incoming] = await dbQuery<boolean[]>(incomingQuery, pair)
	return incoming
}

export async function follow(pair: Pair, notice: Notice): Promise<void> {
	await dbQuery(followQuery, { ...pair, ...notice })
}

export async function unfollow(pair: Pair): Promise<void> {
	await dbQuery(unfollowQuery, pair)
}

export async function unfriend(pair: Pair): Promise<void> {
	await dbQuery(unfriendQuery, pair)
}

export async function requestFriend(pair: Pair, notice: Notice): Promise<void> {
	await dbQuery(requestQuery, { ...pair, ...notice })
}

/** Accepts the friend request user2 sent to user, which makes them friends and notifies user2. */
export async function acceptFriendRequest(
	pair: Pair,
	notice: Notice
): Promise<void> {
	// The direction of the ->friends relationship matches the direction of the previous ->request relationship. Only a request the statement actually removed is accepted, so concurrent accepts can't relate the pair twice.
	await dbQuery(acceptExistingQuery, { ...pair, ...notice })
}

export async function cancelRequest(pair: Pair): Promise<void> {
	await dbQuery(cancelQuery, pair)
}

export async function declineRequest(pair: Pair): Promise<void> {
	await dbQuery(declineQuery, pair)
}
