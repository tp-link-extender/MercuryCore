import { error, type RequestEvent } from "@sveltejs/kit"
import { limitedSources } from "economy/api"
import { LimitedSource } from "economy/types"
import { assetSearch } from "#lib/assetSearch.ts"
import {
	catalogTabTypes,
	libraryTabs,
	libraryTabTypes,
} from "#lib/assetTypes.ts"
import { authorise } from "#lib/server/auth.ts"
import {
	type AssetSort,
	type CatalogPage,
	catalogPage,
} from "#lib/server/db/catalog.ts"
import { economyConnFailedMessage } from "#lib/server/economy.ts"
import { packageItemIds } from "#lib/server/packageItems.ts"
import pageQuery from "#lib/server/pageQuery.ts"
import { ratelimited, tooManyRequestsMessage } from "#lib/server/ratelimit.ts"

async function fetchLimitedIds(f: typeof fetch): Promise<number[]> {
	const sources = await limitedSources(f)
	if (!sources.ok) error(500, economyConnFailedMessage())
	return [...sources.value.set]
		.filter(item => item instanceof LimitedSource)
		.map(item => item.ID)
}

// Only the public source IDs are shared. Purchases and stock checks always use the live ledger.
let limitedIdsCache: Promise<number[]> | undefined
let expires = 0
function limitedAssetIds(f: typeof fetch): Promise<number[]> {
	if (limitedIdsCache && Date.now() < expires) return limitedIdsCache
	expires = Date.now() + 30_000
	const pending = fetchLimitedIds(f).catch((err: unknown) => {
		if (limitedIdsCache === pending) limitedIdsCache = undefined
		throw err
	})
	limitedIdsCache = pending
	return pending
}

const price = (value: string | null, fallback: number): number =>
	value && /^\d{1,3}$/.test(value) ? Number(value) : fallback

export interface AssetBrowsePage extends CatalogPage {
	filters: {
		from: number
		limited: boolean
		offsale: boolean
		search: string
		sort: AssetSort
		to: number
	}
	tab: string
}

export async function browseAssets(
	{
		fetch,
		getClientAddress,
		locals,
		url,
	}: Pick<RequestEvent, "fetch" | "getClientAddress" | "locals" | "url">,
	section: "catalog" | "library"
): Promise<AssetBrowsePage> {
	await authorise(locals)
	const { page, checkPages } = pageQuery(url)
	const params = url.searchParams
	const tabTypes = section === "library" ? libraryTabTypes : catalogTabTypes
	const defaultTab = section === "library" ? libraryTabs[0] : "Hats"
	const requested = params.get("tab") ?? ""
	const tab = Object.hasOwn(tabTypes, requested) ? requested : defaultTab
	const to = price(params.get("to"), 999)
	const sort = params.get("sort")
	const filters: AssetBrowsePage["filters"] = {
		from: Math.min(price(params.get("from"), 0), to),
		limited: section === "catalog" && params.has("limited"),
		offsale: params.has("offsale"),
		search: assetSearch(params),
		sort: sort === "highest" || sort === "lowest" ? sort : "recent",
		to,
	}

	if (filters.search && ratelimited("search", getClientAddress, 60, 30))
		error(429, tooManyRequestsMessage())

	const [packageItems, limitedIds] = await Promise.all([
		packageItemIds(fetch),
		filters.limited ? limitedAssetIds(fetch) : null,
	])
	const results = await catalogPage({
		...filters,
		limitedIds,
		packageItems,
		page,
		type: tabTypes[tab],
	})
	checkPages(results.pages)
	return { ...results, filters, tab }
}
