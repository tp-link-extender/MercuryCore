import { dbQuery, dbQueryOne } from "#lib/server/db/query.ts"
import { Record, type RecordId } from "#lib/server/surreal.ts"
import createQuery from "./groups/create.surql"
import discardQuery from "./groups/discard.surql"
import groupQuery from "./groups/group.surql"
import joinQuery from "./groups/join.surql"
import leaveQuery from "./groups/leave.surql"
import listQuery from "./groups/list.surql"
import membersQuery from "./groups/members.surql"
import ownedQuery from "./groups/owned.surql"

export interface GroupListing {
	id: string
	memberCount: number
	name: string
}

export interface GroupPage extends GroupListing {
	in: boolean
}

export interface GroupMembers {
	memberCount: number
	members: UserWithModeration[]
	name: string
}

/**
 * Lists a page of groups, most members first.
 * @returns The groups on the page, and how many pages there are.
 */
export async function groupsPage(
	page: number,
	includeModerated: boolean
): Promise<{ groups: GroupListing[]; pages: number }> {
	const [groups, pages] = await dbQuery<[GroupListing[], number]>(listQuery, {
		includeModerated,
		page,
	})
	return { groups, pages }
}

/**
 * Finds a group, and whether the viewer is a member of it.
 * @returns The group, or undefined if there is no such group.
 */
export function groupOf(
	id: string,
	viewer: RecordId<"user">,
	includeModerated: boolean
): Promise<GroupPage | undefined> {
	return dbQueryOne<GroupPage>(groupQuery, {
		group: Record("group", id),
		includeModerated,
		user: viewer,
	})
}

/**
 * Finds a group and its members.
 * @returns The group, or undefined if there is no such group.
 */
export function groupMembersOf(
	id: string,
	includeModerated: boolean
): Promise<GroupMembers | undefined> {
	return dbQueryOne<GroupMembers>(membersQuery, {
		group: Record("group", id),
		includeModerated,
	})
}

/**
 * Finds the groups with these ids, with how many members each has.
 * @returns The groups that exist.
 */
export async function ownedGroupsOf(
	ids: string[],
	includeModerated: boolean
): Promise<GroupListing[]> {
	const [groups] = await dbQuery<GroupListing[][]>(ownedQuery, {
		ids: ids.map(id => Record("group", id)),
		includeModerated,
	})
	return groups
}

/**
 * Creates a group, owned by the user who created it.
 * @param economyId The id the group is given in the Economy service, which its record uses so ownership can be resolved from the ledger.
 */
export async function createGroupRecord(
	economyId: string,
	name: string,
	owner: RecordId<"user">
): Promise<void> {
	await dbQuery(createQuery, { economyId, name, user: owner })
}

/** Deletes a group which its creator was not charged for. */
export async function discardGroupRecord(id: string): Promise<void> {
	await dbQuery(discardQuery, { group: Record("group", id) })
}

/** Makes a user a member of a group. Joining again does nothing. */
export async function joinGroup(
	group: RecordId<"group">,
	user: RecordId<"user">
): Promise<void> {
	await dbQuery(joinQuery, { group, user })
}

export async function leaveGroup(
	group: RecordId<"group">,
	user: RecordId<"user">
): Promise<void> {
	await dbQuery(leaveQuery, { group, user })
}
