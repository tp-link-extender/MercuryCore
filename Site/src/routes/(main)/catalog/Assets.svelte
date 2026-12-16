<script lang="ts">
	import Asset from "#components/Asset.svelte"
	import Pagination from "#components/Pagination.svelte"
	import { pageNumber } from "#lib/pageNumber.ts"
	import { page } from "$app/state"
	import { getAssets } from "./data.remote"

	let { data, tabTypes, tabData } = $props()

	const currentPage = () => pageNumber(page.url.searchParams.get("p"))

	const { assets, pages } = $derived(
		await getAssets({
			page: currentPage(),
			type: tabTypes[tabData.currentTab as keyof typeof tabTypes]
		})
	)
</script>

{#if assets.length > 0}
	<div
		class="grid gap-4 grid-cols-2 xl:grid-cols-7 md:grid-cols-6 sm:grid-cols-3">
		{#each assets as asset, num (asset.id)}
			<Asset
				{asset}
				{num}
				total={assets.length}
				symbol={data.currencySymbol} />
		{/each}
	</div>
	{#key page.url}
		<Pagination totalPages={pages} />
	{/key}
{:else}
	<h2 class="pt-12 text-center">
		There are no {tabData.currentTab} for sale yet.
	</h2>
	<p class="pt-2 text-center opacity-75">
		Items appear here once they have been approved and put up for sale.
	</p>
{/if}
