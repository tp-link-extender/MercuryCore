import { error } from "@sveltejs/kit"
import { type } from "arktype"
import { inventoryCopies, type ResalePage } from "economy/api"
import { User } from "economy/types"
import { inventoryTabTypes } from "#lib/assetTypes.ts"
import { m } from "#lib/paraglide/messages.js"
import { authorise } from "#lib/server/auth.ts"
import { inventoryAssetsOf } from "#lib/server/db/inventory.ts"
import { userRecordOf } from "#lib/server/db/social.ts"
import {
	assetCreatorNames,
	economyConnFailedMessage,
	ownedAssets,
} from "#lib/server/economy.ts"
import { Record } from "#lib/server/surreal.ts"
import { getRequestEvent, query } from "$app/server"

const getAssetSchema = type({
	accounts: "boolean",
	tab: type.enumerated(...Object.keys(inventoryTabTypes)),
	username: "string | undefined",
})

async function copyRanges(
	f: typeof fetch,
	ownerId: string,
	ids: number[]
): Promise<Map<number, ResalePage["Copies"]>> {
	const copies = new Map<number, ResalePage["Copies"]>()
	for (let offset = 0; offset < ids.length; offset += 10000) {
		const result = await inventoryCopies(
			f,
			new User(ownerId),
			ids.slice(offset, offset + 10000)
		)
		if (!result.ok) error(500, economyConnFailedMessage())
		for (const [id, ranges] of Object.entries(result.value))
			if (ranges) copies.set(Number(id), ranges)
	}
	return copies
}

export const getAsset = query(
	getAssetSchema,
	async ({ accounts, tab, username }) => {
		const { fetch: f, locals } = getRequestEvent()
		const { user } = await authorise(locals, accounts ? 4 : undefined)
		const owner =
			username == null
				? user
				: await userRecordOf(
						username,
						user.permissionLevel >= 3,
						accounts ? Record("user", user.id) : undefined
					)
		if (typeof owner?.id !== "string") error(404, m.account_not_found())
		const ownerId = owner.id
		const owned = await ownedAssets(f, ownerId)
		if (!owned.ok) error(500, economyConnFailedMessage())
		const { ids, limitedIds } = owned.value
		const assets = await inventoryAssetsOf(
			[...ids].map(id => Record("asset", id)),
			inventoryTabTypes[tab],
			ownerId === user.id
		)
		const limited = assets
			.filter(asset => limitedIds.has(asset.id))
			.map(asset => asset.id)
		const [creators, copies] = await Promise.all([
			assetCreatorNames(
				f,
				assets.map(asset => asset.id)
			),
			copyRanges(f, ownerId, limited),
		])
		return assets.map(({ id, name, iconVersion }) => ({
			copies: limitedIds.has(id) ? (copies.get(id) ?? []) : undefined,
			creator: creators.get(id),
			iconVersion,
			id,
			limited: limitedIds.has(id),
			name,
		}))
	}
)
