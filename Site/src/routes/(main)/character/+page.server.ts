import { error } from "@sveltejs/kit"
import { allowedTypes, packageWearable } from "#lib/character.ts"
import { m } from "#lib/paraglide/messages.js"
import { authorise } from "#lib/server/auth.ts"
import { bodyColoursOf } from "#lib/server/db/appearance.ts"
import {
	type WardrobeAsset,
	wardrobeOf,
	wornStatesOf,
} from "#lib/server/db/character.ts"
import { economyConnFailedMessage, ownedAssets } from "#lib/server/economy.ts"
import { packageItems } from "#lib/server/packageItems.ts"
import { Record } from "#lib/server/surreal.ts"
import type { PageServerLoadEvent } from "./$types"

export type Asset = WardrobeAsset

export async function load({ fetch: f, locals }: PageServerLoadEvent) {
	const { user } = await authorise(locals)
	const bodyColours = await bodyColoursOf(user.username)
	if (!bodyColours) error(404, m.asset_user_not_found())

	const owned = await ownedAssets(f, user.id)
	if (!owned.ok) error(500, economyConnFailedMessage())
	if (owned.value.ids.size === 0) return { assets: [], bodyColours }

	const assets = await wardrobeOf({
		allowedTypes,
		assets: [...owned.value.ids].map(id => Record("asset", id)),
		user: Record("user", user.id),
	})

	// A package counts as worn when every item inside it is worn, so that
	// unequipping anything from it removes its wearing state
	const contents = new Map<number, number[]>()
	const wearables: number[] = []
	for (const asset of assets.filter(a => a.type === 32)) {
		const items = (await packageItems(f, asset.id, user.id)).filter(
			i =>
				i.owned &&
				i.visibility === "Visible" &&
				packageWearable.includes(i.type)
		)
		if (items.length > 0) {
			contents.set(
				asset.id,
				items.map(i => i.id)
			)
			wearables.push(...items.map(i => i.id))
		}
	}

	if (wearables.length > 0) {
		const worn = await wornStatesOf(wearables, Record("user", user.id))
		const wornIds = new Set(worn.filter(w => w.worn).map(w => w.id))
		for (const [pkgId, items] of contents) {
			const pkg = assets.find(a => a.id === pkgId)
			if (pkg && items.every(id => wornIds.has(id))) pkg.wearing = true
		}
	}

	return { assets, bodyColours }
}
