import { error } from "@sveltejs/kit"
import { assetSettingsOf } from "#lib/server/db/catalog.ts"
import { editableAsset } from "#lib/server/ownership.ts"
import { encode } from "#lib/urlName.ts"
import type { PageServerLoadEvent } from "./$types"

export async function load({ params }: PageServerLoadEvent) {
	// catalog managers (level 3) may view settings; editing needs level 4, enforced by the form handlers
	const { assetId } = await editableAsset(params.id, {
		forbidden: "You do not have permission to view this page",
		minLevel: 3,
	})

	const asset = await assetSettingsOf(assetId)
	if (!asset) error(404, "Not Found")

	return {
		...asset,
		slug: encode(asset.name),
	}
}
