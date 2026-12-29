import { catalogTabTypes, libraryTabTypes } from "#lib/assetTypes.ts"
import { dbQuery } from "#lib/server/db/query.ts"
import {
	type PlaceIconRow,
	withAssetIconVersions,
	withPlaceIconVersions,
} from "#lib/server/images.ts"
import type { RecordId } from "#lib/server/surreal.ts"
import assetsQuery from "./search/assets.surql"
import groupsQuery from "./search/groups.surql"
import placesQuery from "./search/places.surql"
import suggestionsQuery from "./search/suggestions.surql"
import usernamesQuery from "./search/usernames.surql"
import usersQuery from "./search/users.surql"

export interface SearchAsset {
	iconVersion: string
	id: number
	name: string
	price: number
}

export interface SearchGroup {
	id: string
	memberCount: number
	name: string
}

export interface SearchPlace {
	dislikeCount: number
	iconVersion: string
	id: number
	likeCount: number
	name: string
	playerCount: number
}

export async function searchUsernames(term: string): Promise<string[]> {
	const [names] = await dbQuery<string[][]>(usernamesQuery, { term })
	return names
}

export interface UserSuggestion extends BasicUser {
	friend: boolean
}

export async function suggestUsers(
	viewer: RecordId<"user">,
	term: string
): Promise<UserSuggestion[]> {
	const [, suggestions] = await dbQuery<[unknown, UserSuggestion[]]>(
		suggestionsQuery,
		{ term, viewer }
	)
	return suggestions
}

export async function searchUsers(
	query: string,
	includeModerated: boolean
): Promise<UserWithModeration[]> {
	const [users] = await dbQuery<UserWithModeration[][]>(usersQuery, {
		includeModerated,
		query,
	})
	return users
}

export async function searchPlaces(query: string): Promise<SearchPlace[]> {
	const [rows] = await dbQuery<PlaceIconRow<SearchPlace>[][]>(placesQuery, {
		query,
	})
	return withPlaceIconVersions(rows)
}

/**
 * Searches the Catalog or Library, leaving out package contents, which are sold as bundles.
 * @param packageItems The ids of assets inside packages.
 */
export async function searchAssets(
	query: string,
	packageItems: number[],
	category: "assets" | "library" = "assets"
): Promise<SearchAsset[]> {
	const [rows] = await dbQuery<Omit<SearchAsset, "iconVersion">[][]>(
		assetsQuery,
		{
			library: category === "library",
			packageItems,
			query,
			types: Object.values(
				category === "library" ? libraryTabTypes : catalogTabTypes
			),
		}
	)
	return withAssetIconVersions(rows)
}

export async function searchGroups(
	query: string,
	includeModerated: boolean
): Promise<SearchGroup[]> {
	const [groups] = await dbQuery<SearchGroup[][]>(groupsQuery, {
		includeModerated,
		query,
	})
	return groups
}
