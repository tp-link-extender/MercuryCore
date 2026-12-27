<script lang="ts">
	import { untrack } from "svelte"
	import Asset from "#components/Asset.svelte"
	import TabData from "#components/TabData.ts"
	import TabNav from "#components/TabNav.svelte"
	import { catalogTabTypes, inventoryTabTypes } from "#lib/assetTypes.ts"
	import { inventoryCards } from "#lib/limited.ts"
	import { m } from "#lib/paraglide/messages.js"
	import { tabLabel } from "#lib/tabLabel.ts"
	import { emptyMessage } from "../character/emptyMessage.ts"
	import { getAsset } from "./inventory.remote"

	const { url, symbol, username }: {
		url: string
		symbol: string
		username?: string
	} = $props()

	let tabData = $state(untrack(() => TabData(url, Object.keys(inventoryTabTypes))))

	const assets = $derived(await getAsset({ tab: tabData.currentTab, username }))
	const batchSize = 100
	let perItem = $state(batchSize)
	const { cards, hasMore } = $derived(inventoryCards(assets, perItem))
</script>

<div class="grid grid-cols-[minmax(0,1fr)] md:grid-cols-[9.25rem_minmax(0,1fr)] gap-7 md:gap-x-12">
	<TabNav bind:tabData labelForTab={tabLabel} ariaLabel={m.nav_inventory()} syncUrl vertical />
	<div class="w-full min-w-0">
		{#if cards.length > 0}
			<div class="grid gap-x-4 gap-y-2.5 grid-cols-2 sm:grid-cols-3 lg:grid-cols-5">
				{#each cards as { asset, serial }, num (`${asset.id}:${serial ?? 0}`)}
					<Asset
						catalog
						showPrice={false}
						{asset}
						{serial}
						{num}
						total={cards.length}
						{symbol} />
				{/each}
			</div>
			{#if hasMore}
				<div class="flex justify-center pt-4">
					<button type="button" class="btn btn-secondary" onclick={() => perItem += batchSize}>
						{m.limited_more_copies()}
					</button>
				</div>
			{/if}
		{:else if username}
			<p class="pt-12 text-center">{m.profile_inventory_empty()}</p>
		{:else}
			<h2 class="pt-12 text-center">
				{emptyMessage(tabData.currentTab)}
			</h2>
			{#if Object.hasOwn(catalogTabTypes, tabData.currentTab)}
				<h3 class="pt-4 text-center">
					{m.asset_head_to_before()}
					<a href="/catalog?tab={tabData.currentTab}">{m.nav_catalog()}</a>
					{m.asset_head_to_after()}
				</h3>
			{/if}
		{/if}
	</div>
</div>
