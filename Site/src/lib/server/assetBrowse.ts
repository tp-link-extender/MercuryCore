import { error, type RequestEvent } from "@sveltejs/kit"
import { type LimitedListing, limitedListings } from "economy/api"
import { maxAssetPrice, parseAssetPrice } from "#lib/assetPrice.ts"
import { assetSearch } from "#lib/assetSearch.ts"
import {
	catalogTabTypes,
	libraryTabs,
	libraryTabTypes,
} from "#lib/assetTypes.ts"
import { authorise } from "#lib/server/auth.ts"
import {
	type AssetSort,
	type CatalogAsset,
	type CatalogPage,
	catalogPage,
} from "#lib/server/db/catalog.ts"
import {
	assetCreatorNames,
	economyConnFailedMessage,
} from "#lib/server/economy.ts"
import { packageItemIds } from "#lib/server/packageItems.ts"
import pageQuery from "#lib/server/pageQuery.ts"
import { ratelimited, tooManyRequestsMessage } from "#lib/server/ratelimit.ts"

export interface AssetBrowsePage extends CatalogPage {
	creators: Map<number, string>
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

export async function assetSales(
	f: typeof fetch
): Promise<Map<number, LimitedListing>> {
	const listings = await limitedListings(f)
	if (!listings.ok) error(500, economyConnFailedMessage())
	return new Map(listings.value.map(sale => [sale.ID, sale]))
}

export async function assetGridData(
	f: typeof fetch,
	assets: CatalogAsset[],
	sales?: Map<number, LimitedListing>
): Promise<Pick<AssetBrowsePage, "assets" | "creators">> {
	for (const asset of assets) {
		const sale = sales?.get(asset.id)
		if (!sale) continue
		asset.limited = true
		asset.price = sale.BestPrice ?? asset.price
		asset.forSale =
			sale.BestPrice != null || (asset.forSale && sale.Available)
	}
	const creators = await assetCreatorNames(
		f,
		assets.map(asset => asset.id)
	)
	return { assets, creators }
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
	const to = parseAssetPrice(params.get("to")) ?? maxAssetPrice
	const sort = params.get("sort")
	const filters: AssetBrowsePage["filters"] = {
		from: Math.min(parseAssetPrice(params.get("from")) ?? 0, to),
		limited: section === "catalog" && params.has("limited"),
		offsale: params.has("offsale"),
		search: assetSearch(params),
		sort: sort === "highest" || sort === "lowest" ? sort : "recent",
		to,
	}

	if (filters.search && ratelimited("search", getClientAddress, 60, 30))
		error(429, tooManyRequestsMessage())

	const [packageItems, sales] = await Promise.all([
		packageItemIds(fetch),
		section === "catalog"
			? assetSales(fetch)
			: new Map<number, LimitedListing>(),
	])
	const resalePrices: { [id: string]: number } = {}
	const closedIds: number[] = []
	for (const sale of sales.values())
		if (sale.BestPrice != null) resalePrices[sale.ID] = sale.BestPrice
		else if (!sale.Available) closedIds.push(sale.ID)
	const results = await catalogPage({
		...filters,
		closedIds,
		limitedIds: filters.limited ? [...sales.keys()] : null,
		packageItems,
		page,
		resalePrices,
		type: tabTypes[tab],
	})
	checkPages(results.pages)
	const grid = await assetGridData(fetch, results.assets, sales)
	return { ...results, ...grid, filters, tab }
}
