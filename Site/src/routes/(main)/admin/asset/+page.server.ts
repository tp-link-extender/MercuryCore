import { authorise } from "#lib/server/auth.ts"
import { type PendingAsset, pendingAssets } from "#lib/server/db/catalog.ts"
import {
	type PendingThumbnail,
	pendingThumbnails,
} from "#lib/server/db/places.ts"
import { assetOwner, type OwnedUser } from "#lib/server/economy.ts"
import pageQuery from "#lib/server/pageQuery.ts"
import {
	type PendingBanner,
	pendingBanners,
} from "#lib/server/profileBanner.ts"
import type { PageServerLoadEvent } from "./$types"

// Keep all kinds of submission in reach even when one queue has a backlog.
const perQueue = 24

interface ApprovalPage {
	assets: (PendingAsset & { owner: OwnedUser | null })[]
	banners: PendingBanner[]
	pages: number
	thumbnails: PendingThumbnail[]
}

export async function load({
	fetch: f,
	locals,
	url,
}: PageServerLoadEvent): Promise<ApprovalPage> {
	await authorise(locals, 3)
	const { page, checkPages } = pageQuery(url)
	const [catalog, places, profiles] = await Promise.all([
		pendingAssets(page, perQueue),
		pendingThumbnails(page, perQueue),
		pendingBanners(page, perQueue),
	])
	const pages = Math.ceil(
		Math.max(catalog.total, places.total, profiles.total) / perQueue
	)
	checkPages(pages)

	const assets = await Promise.all(
		catalog.assets.map(async asset => {
			const owner = await assetOwner(f, asset.id, asset.type).catch(
				err => {
					console.error(
						"Failed to load owner for pending asset",
						asset.id,
						err
					)
					return null
				}
			)
			return Object.assign(asset, {
				owner: owner?.ok && !owner.value?.banned ? owner.value : null,
			})
		})
	)

	return {
		assets,
		banners: profiles.banners,
		pages,
		thumbnails: places.thumbnails,
	}
}
