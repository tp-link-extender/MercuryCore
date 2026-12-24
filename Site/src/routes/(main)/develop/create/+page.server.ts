import { error } from "@sveltejs/kit"
import { prices } from "economy/api"
import { m } from "#lib/paraglide/messages.js"
import { authorise } from "#lib/server/auth.ts"
import { economyConnFailedMessage } from "#lib/server/economy.ts"
import type { PageServerLoadEvent } from "./$types"
import assetTypes, { canCreateAssetType } from "./assetTypes"

const selectable: readonly string[] = assetTypes

export const load = async ({ url, locals, fetch: f }: PageServerLoadEvent) => {
	const { user } = await authorise(locals)
	const assetType = url.searchParams.get("asset")
	// a type this page can't create has no option to select, so reject it rather than quietly showing another type
	if (assetType && !selectable.includes(assetType))
		error(400, m.develop_asset_type_invalid())
	if (assetType && !canCreateAssetType(assetType, user.permissionLevel))
		error(403, m.develop_asset_type_forbidden())

	const fees = user.permissionLevel < 3 ? await prices(f) : undefined
	if (fees && !fees.ok) error(503, economyConnFailedMessage())
	return {
		assetType,
		assetTypes: selectable.filter(type =>
			canCreateAssetType(type, user.permissionLevel)
		),
		clothingPrice: fees?.value.unlimitedSourcePrice ?? 0n,
	}
}
