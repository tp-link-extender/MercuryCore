import { error } from "@sveltejs/kit"
import { type } from "arktype"
import { authorise } from "#lib/server/auth.ts"
import { inventoryAssetsOf } from "#lib/server/db/inventory.ts"
import { economyConnFailedMessage, ownedAssetIds } from "#lib/server/economy.ts"
import { Record } from "#lib/server/surreal.ts"
import { getRequestEvent, query } from "$app/server"

const getAssetSchema = type("number")

export const getAsset = query(getAssetSchema, async t => {
	const { fetch: f, locals } = getRequestEvent()
	const { user } = await authorise(locals)
	const ids = await ownedAssetIds(f, user.id)
	if (!ids.ok) error(500, economyConnFailedMessage())
	const assets = await inventoryAssetsOf(
		[...ids.value].map(id => Record("asset", id))
	)
	return assets.filter(asset => asset.type === t)
})
