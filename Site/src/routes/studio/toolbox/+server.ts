import type { RequestEvent } from "@sveltejs/kit"
import { inventory } from "economy/api"
import { User } from "economy/types"
import { render } from "svelte/server"
import { libraryTabTypes } from "#lib/assetTypes.ts"
import { m } from "#lib/paraglide/messages.js"
import config from "#lib/server/config.ts"
import { createdIdsFromInventory } from "#lib/server/createdAssets.ts"
import { catalogPage } from "#lib/server/db/catalog.ts"
import { ownedIdsFromInventory } from "#lib/server/economy.ts"
import { packageItemIds } from "#lib/server/packageItems.ts"
import { ratelimited } from "#lib/server/ratelimit.ts"
import { studioPage } from "../studioPage.ts"
import { type Filters, readFilters, type ToolboxPage } from "./browse.ts"
import { withPreviews } from "./previews.server.ts"
import StudioToolbox from "./StudioToolbox.svelte"
import css from "./toolbox.css?raw"

async function browse(
	f: typeof fetch,
	userId: string,
	filters: Filters
): Promise<ToolboxPage> {
	const items = await inventory(f, new User(userId))
	if (!items.ok) throw new Error("Inventory unavailable")
	// Creators can hold the source without a separate copy. Library excludes package contents.
	const created = await createdIdsFromInventory(f, items.value, {
		includePackages: !filters.library,
	})
	if (!created.ok) throw new Error("Asset sources unavailable")
	const owned = ownedIdsFromInventory(items.value).union(created.value)
	const type = libraryTabTypes[filters.category]
	// The Catalog query enforces Visible and applies the ID scope before counting and paging.
	const args = {
		descending: false,
		from: 0,
		limitedIds: filters.library ? null : [...owned],
		offsale: !filters.library,
		packageItems: filters.library ? await packageItemIds(f) : [],
		page: filters.page,
		search: filters.search,
		to: filters.library && !filters.paid ? 0 : Number.MAX_SAFE_INTEGER,
		type,
	}
	let page = await catalogPage(args)
	if (filters.page > page.pages) {
		filters.page = page.pages
		page = await catalogPage({ ...args, page: filters.page })
	}
	const assets = await withPreviews(page.assets, type)
	return {
		...page,
		assets: assets.map(asset =>
			Object.assign(asset, { owned: owned.has(asset.id) })
		),
	}
}

export async function GET(event: RequestEvent): Promise<Response> {
	const { locals, url } = event
	const filters = readFilters(url)
	let results: ToolboxPage | undefined
	let issue: string | undefined
	let status = 200
	if (!locals.user || !locals.session || locals.moderated) {
		issue = m.toolbox_sign_in()
		status = 403
	} else if (
		filters.search &&
		ratelimited("search", event.getClientAddress, 60, 30)
	) {
		issue = m.toolbox_slow_down()
		status = 429
	} else
		try {
			results = await browse(event.fetch, locals.user.id, filters)
		} catch (err) {
			console.error("Studio Toolbox browse failed", err)
			issue = m.toolbox_unavailable()
			status = 503
		}
	const document = await render(StudioToolbox, {
		props: {
			currency: config.CurrencySymbol,
			filters,
			issue,
			name: config.Name,
			results,
			url: url.href,
		},
	})
	return studioPage(locals, document, css, status)
}
