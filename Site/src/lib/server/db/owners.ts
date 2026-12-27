import type { AssetData, GroupData, UserData } from "#lib/economy.ts"
import { dbQuery, dbQueryOne } from "#lib/server/db/query.ts"
import { Record, type RecordId } from "#lib/server/surreal.ts"
import ownersQuery from "./owners/records.surql"
import ownerUserQuery from "./owners/user.surql"

/** Ownership checks still need the account ID when the public profile is hidden. */
export interface OwnerUser extends BasicUser {
	banned: boolean
	id: string
}

/**
 * Finds a user as an owner is shown.
 * @returns The user, or null if there is no such user.
 */
export async function ownerUserOf(id: string): Promise<OwnerUser | null> {
	const user = await dbQueryOne<OwnerUser>(ownerUserQuery, {
		user: Record("user", id),
	})
	return user ?? null
}

/** Finds how to show the users, groups and assets that own items. */
export function ownerRecordsOf(args: {
	assets: RecordId<"asset">[]
	groups: RecordId<"group">[]
	users: RecordId<"user">[]
}): Promise<[UserData[], GroupData[], AssetData[]]> {
	return dbQuery<[UserData[], GroupData[], AssetData[]]>(ownersQuery, {
		assetsList: args.assets,
		groupsList: args.groups,
		usersList: args.users,
	})
}
