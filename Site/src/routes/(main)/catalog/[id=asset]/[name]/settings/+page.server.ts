import { error } from "@sveltejs/kit"
import { m } from "#lib/paraglide/messages.js"
import { assetSettingsOf } from "#lib/server/db/catalog.ts"
import { editableAsset } from "#lib/server/ownership.ts"
import { encode } from "#lib/urlName.ts"
import type { PageServerLoadEvent } from "./$types"

export async function load({ params }: PageServerLoadEvent) {
	// catalog managers (level 3) may view settings; editing needs level 4, enforced by the form handlers
	const { assetId } = await editableAsset(params.id, {
		forbidden: m.asset_view_forbidden(),
		minLevel: 3,
	})

	const asset = await assetSettingsOf(assetId)
	if (!asset) error(404, m.asset_not_found())

	return {
		...asset,
		slug: encode(asset.name),
	}
}
