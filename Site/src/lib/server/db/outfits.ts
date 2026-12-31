import { oneEquippable, packageWearable } from "#lib/character.ts"
import { Record } from "#lib/server/surreal.ts"
import type { BodyColours } from "./appearance.ts"
import edit from "./character/edit.surql"
import list from "./character/outfits.surql"
import save from "./character/save.surql"
import thumbnail from "./character/thumbnail.surql"
import wear from "./character/wear.surql"
import { dbQuery, dbQueryOne, txValue } from "./query.ts"

export interface Outfit {
	colours: BodyColours
	id: string
	items: number[]
	name: string
	version: number
}

const records = (user: string, id?: string) => ({
	outfit: id ? Record("outfit", id) : undefined,
	user: Record("user", user),
})

export async function outfitsOf(user: string): Promise<Outfit[]> {
	const [rows] = await dbQuery<Outfit[][]>(list, records(user))
	return rows
}

export const outfitThumbnail = (
	user: string,
	id: string,
	version: number
): Promise<string | undefined> =>
	dbQueryOne<string>(thumbnail, { ...records(user, id), version })

export const saveOutfit = async (
	user: string,
	id: string | undefined,
	name: string,
	image: string,
	version: string
): Promise<boolean> =>
	txValue(
		await dbQuery<boolean[]>(save, {
			...records(user, id),
			image,
			name,
			version,
		})
	) === true

export const wearOutfit = async (
	user: string,
	id?: string,
	owned: number[] = []
): Promise<boolean> =>
	txValue(
		await dbQuery<boolean[]>(wear, {
			...records(user, id),
			oneEquippable,
			owned,
			wearable: packageWearable,
		})
	) === true

export async function editOutfit(
	user: string,
	id: string,
	action: "rename" | "delete",
	name: string
): Promise<boolean> {
	const [changed] = await dbQuery<unknown[][]>(edit, {
		...records(user, id),
		action,
		name,
	})
	return !!changed?.length
}
