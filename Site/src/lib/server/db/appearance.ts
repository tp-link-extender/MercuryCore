import { dbQueryOne } from "#lib/server/db/query.ts"
import { db, Record, type RecordId } from "#lib/server/surreal.ts"
import bodyColoursQuery from "./appearance/bodyColours.surql"
import paintQuery from "./appearance/paint.surql"
import userIdQuery from "./appearance/userId.surql"
import wornAssetsQuery from "./appearance/wornAssets.surql"

export interface BodyColours {
	Head: number
	LeftArm: number
	LeftLeg: number
	RightArm: number
	RightLeg: number
	Torso: number
}

/**
 * Finds the record id of a user from their username.
 * @returns The id, or undefined if there is no such user.
 */
export async function userIdOf(
	username: string
): Promise<RecordId<"user"> | undefined> {
	const user = await dbQueryOne<{ id: RecordId<"user"> }>(userIdQuery, {
		username,
	})
	return user?.id
}

/**
 * Finds the body colours of a user, which the character appearance is built from.
 * @returns The body colours, or undefined if there is no such user.
 */
export async function bodyColoursOf(
	username: string
): Promise<BodyColours | undefined> {
	const user = await dbQueryOne<{ bodyColours: BodyColours }>(
		bodyColoursQuery,
		{ username }
	)
	return user?.bodyColours
}

/**
 * Finds the ids of the assets a user is wearing.
 * @returns The asset ids, or undefined if there is no such user.
 */
export async function wornAssetsOf(
	username: string
): Promise<number[] | undefined> {
	const user = await dbQueryOne<{ wearing: number[] }>(wornAssetsQuery, {
		username,
	})
	return user?.wearing
}

/** Sets one of a user's body colours, leaving the others as they are so two paints at once can't undo each other. */
export async function paintBodyPart(
	id: string,
	part: keyof BodyColours,
	colour: number
): Promise<void> {
	await dbQueryOne(paintQuery, {
		colour,
		part,
		user: Record("user", id),
	})
}
