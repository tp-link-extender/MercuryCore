import { error } from "@sveltejs/kit"
import { supportsLimited } from "#lib/limited.ts"
import { m } from "#lib/paraglide/messages.js"
import { canManageLimiteds } from "#lib/permissionLevels.ts"
import { assetSettingsOf } from "#lib/server/db/catalog.ts"
import { limitedSale } from "#lib/server/economy.ts"
import { editableAsset } from "#lib/server/ownership.ts"
import { encode } from "#lib/urlName.ts"
import type { PageServerLoadEvent } from "./$types"

export async function load({ params, fetch }: PageServerLoadEvent) {
	const { assetId, user } = await editableAsset(params.id, {
		forbidden: m.asset_view_forbidden(),
		minLevel: 3,
	})

	const asset = await assetSettingsOf(assetId)
	if (!asset) error(404, m.asset_not_found())

	const sale = supportsLimited(asset.type)
		? await limitedSale(fetch, assetId)
		: undefined
	return {
		...asset,
		limited: sale != null,
		sale: canManageLimiteds(user.permissionLevel) ? sale : undefined,
		slug: encode(asset.name),
	}
}
