import { error } from "@sveltejs/kit"
import { m } from "#lib/paraglide/messages.js"
import { assetSettingsOf } from "#lib/server/db/catalog.ts"
import { limitedSale } from "#lib/server/economy.ts"
import { assetThumbnailPath, fileVersion } from "#lib/server/images.ts"
import { finishLimitedEdit } from "#lib/server/limitedSettings.ts"
import { editableAsset } from "#lib/server/ownership.ts"
import { encode } from "#lib/urlName.ts"
import type { PageServerLoadEvent } from "./$types"

export async function load({ params, fetch }: PageServerLoadEvent) {
	const {
		assetId,
		asset: check,
		canEdit,
		canManageSale,
		limited,
	} = await editableAsset(params.id, "view")

	if (
		check.pendingSale &&
		(await finishLimitedEdit(fetch, assetId, check.pendingSale)) ===
			"unknown"
	)
		error(503, m.limited_save_pending())

	const [asset, iconVersion, sale] = await Promise.all([
		assetSettingsOf(assetId),
		fileVersion(
			assetThumbnailPath(
				assetId,
				[4, 10].includes(check.type) ? check.fileVersion : undefined
			)
		),
		canManageSale ? limitedSale(fetch, assetId) : undefined,
	])
	if (!asset) error(404, m.asset_not_found())
	if (canManageSale && !sale) error(409, m.limited_failed())
	return {
		...asset,
		canEdit,
		iconVersion,
		limited,
		sale,
		slug: encode(asset.name),
	}
}
