import { assetSearch } from "#lib/assetSearch.ts"
import { libraryTabs } from "#lib/assetTypes.ts"
import { pageNumber } from "#lib/pageNumber.ts"
import type { CatalogAsset, CatalogPage } from "#lib/server/db/catalog.ts"

export interface ToolboxPage extends CatalogPage {
	assets: (CatalogAsset & { owned: boolean; preview: string })[]
}

export function isFreeListing(
	asset: Pick<CatalogAsset, "forSale" | "price">
): boolean {
	return asset.forSale && asset.price === 0
}

export interface Filters {
	category: (typeof libraryTabs)[number]
	legacy: boolean
	library: boolean
	page: number
	paid: boolean
	search: string
}

export function readFilters(url: URL): Filters {
	const p = url.searchParams
	const page = pageNumber(p.get("p"))
	return {
		category:
			libraryTabs.find(tab => tab === p.get("category")) ?? "Models",
		legacy: p.get("studio") === "2013",
		library: p.get("tab") === "library",
		page: page <= 1000000 ? page : 1,
		paid: p.get("paid") === "1",
		search: assetSearch(p),
	}
}

export function toolboxLink(filters: Filters): string {
	const p = new URLSearchParams({
		category: filters.category,
		tab: filters.library ? "library" : "mine",
	})
	if (filters.search) p.set("q", filters.search)
	if (filters.legacy) p.set("studio", "2013")
	if (filters.paid) p.set("paid", "1")
	if (filters.page > 1) p.set("p", String(filters.page))
	return `/studio/toolbox?${p}`
}
