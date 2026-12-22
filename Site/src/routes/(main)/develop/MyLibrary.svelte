<script lang="ts">
	import Asset from "#components/Asset.svelte"
	import Pagination from "#components/Pagination.svelte"
	import { linkedTabData } from "#components/TabData.ts"
	import TabNav from "#components/TabNav.svelte"
	import { catalogTabTypes, libraryTabs, libraryTabTypes } from "#lib/assetTypes.ts"
	import { pageNumber } from "#lib/pageNumber.ts"
	import { m } from "#lib/paraglide/messages.js"
	import { page } from "$app/state"
	import { getLibraryAssets } from "./library.remote.ts"

	const { permissionLevel, symbol }: {
		permissionLevel: number
		symbol: string
	} = $props()

	const labels = $derived({
		Audio: m.library_audio(),
		Decals: m.library_decals(),
		Hats: m.catalog_hats(),
		Meshes: m.library_meshes(),
		Models: m.library_models(),
		Pants: m.catalog_pants(),
		Scripts: m.library_scripts(),
		Shirts: m.catalog_shirts(),
		"T-Shirts": m.catalog_tshirts(),
	})
	const clothingTabs = $derived(permissionLevel >= 5
		? ["T-Shirts", "Shirts", "Pants", "Hats"] as const
		: ["T-Shirts", "Shirts", "Pants"] as const
	)
	const tabs = $derived([...clothingTabs, ...libraryTabs])
	const category = $derived(tabs.find(tab => tab === page.url.searchParams.get("category")) ?? tabs[0])
	const tabData = $derived({
		...linkedTabData(page.url.href, tabs.map(tab => labels[tab]), labels[category], "category"),
		groups: [{ name: m.catalog_clothing(), tabs: clothingTabs.map(tab => labels[tab]) }],
	})

	function tabHref(label: string): string {
		const params = new URLSearchParams(page.url.search)
		const selected = tabs.find(tab => labels[tab] === label) ?? tabs[0]
		params.set("tab", m.develop_my_library())
		params.set("category", selected)
		if (selected !== category) params.delete("p")
		return `/develop?${params}`
	}

	const type = $derived(catalogTabTypes[category] ?? libraryTabTypes[category])
	const currentPage = $derived(pageNumber(page.url.searchParams.get("p")))
	const results = $derived(await getLibraryAssets({ page: currentPage, type }))
</script>

<TabNav {tabData} hrefForTab={tabHref} ariaLabel={m.develop_my_library()} justify class="<sm:[&>li]:min-w-1/3" />
{#if results.assets.length}
	<div class="grid gap-x-4 gap-y-2.5 grid-cols-2 sm:grid-cols-3 lg:grid-cols-5">
		{#each results.assets as asset, num (asset.id)}
			<Asset catalog {asset} {num} total={results.assets.length} {symbol} showPrice={false} />
		{/each}
	</div>
{:else}
	<h2 class="pt-12 text-center">{m.develop_library_empty()}</h2>
{/if}
{#if results.pages > 1 || currentPage > 1}
	<Pagination totalPages={results.pages} />
{/if}
