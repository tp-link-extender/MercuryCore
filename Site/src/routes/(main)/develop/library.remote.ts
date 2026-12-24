import { error } from "@sveltejs/kit"
import { type } from "arktype"
import { catalogTabTypes, libraryTabTypes } from "#lib/assetTypes.ts"
import { authorise } from "#lib/server/auth.ts"
import { createdAssetIds } from "#lib/server/createdAssets.ts"
import { libraryPage, libraryPageSize } from "#lib/server/db/catalog.ts"
import { economyConnFailedMessage } from "#lib/server/economy.ts"
import { Record } from "#lib/server/surreal.ts"
import { getRequestEvent, query } from "$app/server"

const schema = type({
	page: type("number.integer >= 1").atMost(
		Math.floor(Number.MAX_SAFE_INTEGER / libraryPageSize) + 1
	),
	type: type.enumerated(
		catalogTabTypes["T-Shirts"],
		catalogTabTypes.Shirts,
		catalogTabTypes.Pants,
		catalogTabTypes.Hats,
		...Object.values(libraryTabTypes)
	),
})

export const getLibraryAssets = query(
	schema,
	async ({ type: assetType, page }) => {
		const { fetch: f, locals } = getRequestEvent()
		const { user } = await authorise(
			locals,
			assetType === catalogTabTypes.Hats ? 5 : undefined
		)
		const ids = await createdAssetIds(f, user.id)
		if (!ids.ok) error(500, economyConnFailedMessage())
		return libraryPage(
			[...ids.value].map(id => Record("asset", id)),
			assetType,
			page
		)
	}
)
