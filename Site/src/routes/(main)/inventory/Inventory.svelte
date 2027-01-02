<script lang="ts">
	import { untrack } from "svelte"
	import ItemLink from "#components/ItemLink.svelte"
	import LoadBoundary from "#components/LoadBoundary.svelte"
	import TabData from "#components/TabData.ts"
	import TabNav from "#components/TabNav.svelte"
	import { catalogTabTypes, type inventoryTabs } from "#lib/assetTypes.ts"
	import { inventoryCards } from "#lib/limited.ts"
	import { m } from "#lib/paraglide/messages.js"
	import { tabLabel } from "#lib/tabLabel.ts"
	import { emptyMessage } from "../character/emptyMessage.ts"
	import { getAsset } from "./inventory.remote"

	const { url, username, accounts = false }: {
		accounts?: boolean
		url: string
		username?: string
	} = $props()

	// Grouped and ordered like the Catalog
	const tabs = ["Hats", "Packages", "Heads", "Faces", "T-Shirts", "Shirts", "Pants", "Gear", "Decals", "Audio", "Models", "Meshes", "Scripts"] satisfies (typeof inventoryTabs)[number][]
	let tabData = $state(untrack(() => TabData(url, tabs, undefined, "tab", [
		{ name: "Body", tabs: ["Heads", "Faces"] },
		{ name: "Clothing", tabs: ["T-Shirts", "Shirts", "Pants"] },
	])))

	const query = $derived({ accounts, tab: tabData.currentTab, username })
	const batchSize = 100
	let perItem = $state(batchSize)
</script>

<div class="grid grid-cols-[minmax(0,1fr)] md:grid-cols-[12rem_minmax(0,1fr)] gap-7 md:gap-x-12">
	<TabNav bind:tabData labelForTab={tabLabel} ariaLabel={m.nav_inventory()} syncUrl vertical />
	<div class="w-full min-w-0">
		<LoadBoundary resetKey={JSON.stringify(query)} onretry={() => getAsset(query).refresh()}>
			{const assets = $derived(await getAsset(query))}
			{const list = $derived(inventoryCards(assets, perItem))}
			{#if list.cards.length > 0}
				<div class="grid gap-x-4 gap-y-5 grid-cols-2 sm:grid-cols-3 lg:grid-cols-5">
					{#each list.cards as { asset, serial }, num (`${asset.id}:${serial ?? 0}`)}
						<ItemLink {asset} {serial} {num} total={list.cards.length} creator={asset.creator} />
					{/each}
				</div>
				{#if list.hasMore}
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
		</LoadBoundary>
	</div>
</div>
