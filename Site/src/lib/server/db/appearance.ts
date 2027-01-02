import { typeToNumber } from "#lib/assetTypes.ts"
import { dbQueryOne } from "#lib/server/db/query.ts"
import { Record } from "#lib/server/surreal.ts"
import bodyColoursQuery from "./appearance/bodyColours.surql"
import modelQuery from "./appearance/model.surql"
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

export interface AvatarRender {
	account: string
	current: boolean
	model?: boolean
	pending?: string
	version?: string
}

export const avatarOf = (username: string): Promise<AvatarRender | undefined> =>
	dbQueryOne<AvatarRender>(userIdQuery, { username })

interface VisibleAvatar {
	account: string
	model?: boolean
	status?: string
	username: string
	version?: string
}

export const visibleAvatarOf = (
	username: string,
	includeModerated: boolean
): Promise<VisibleAvatar | undefined> =>
	dbQueryOne<VisibleAvatar>(modelQuery, { includeModerated, username })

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
 * Finds the worn asset IDs for a play session or, without a ticket, for an avatar render.
 * @returns The asset ids, or undefined if there is no such user.
 */
export async function wornAssetsOf(
	username: string,
	joinTicket: string | null
): Promise<number[] | undefined> {
	const user = await dbQueryOne<{ wearing: number[] }>(wornAssetsQuery, {
		gear: typeToNumber.Gear,
		playing: joinTicket === null ? null : Record("playing", joinTicket),
		username,
	})
	return user?.wearing
}

export async function paintBody(
	id: string,
	colours: BodyColours
): Promise<void> {
	await dbQueryOne(paintQuery, {
		colours,
		user: Record("user", id),
	})
}
