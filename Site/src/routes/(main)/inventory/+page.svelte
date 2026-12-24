<script lang="ts">
	import { untrack } from "svelte"
	import Asset from "#components/Asset.svelte"
	import Head from "#components/Head.svelte"
	import SidebarShell from "#components/SidebarShell.svelte"
	import TabData from "#components/TabData.ts"
	import { catalogTabTypes } from "#lib/assetTypes.ts"
	import { getAsset } from "./inventory.remote"

	const { data } = $props()

	const tabTypes = Object.freeze({
		Decals: 13,
		Faces: 18,
		Hats: 8,
		Packages: 32, 
		Pants: 12,
		Shirts: 11,
		"T-Shirts": 2
	})

	let tabData = $state(untrack(() => TabData(data.url, Object.keys(tabTypes))))

	// an unknown ?tab= value has no type, so fall back to the first tab rather than querying with undefined
	const tabType = $derived(
		tabTypes[tabData.currentTab as keyof typeof tabTypes] ?? tabTypes.Decals
	)

	const assets = $derived(await getAsset(tabType))
</script>

<Head name={data.siteName} title="Inventory" />

<h1 class="ctnr pb-8">Inventory</h1>

<SidebarShell bind:tabData balanced={false} syncUrl class="max-w-300">
	<div class="w-full min-w-0">
		{#if assets.length > 0}
			<div
				class="grid gap-4 grid-cols-2 xl:grid-cols-6 md:grid-cols-4 sm:grid-cols-3">
				{#each assets as asset, num (asset.id)}
					<Asset
						{asset}
						{num}
						total={assets.length}
						symbol={data.currencySymbol} />
				{/each}
			</div>
		{:else}
			<h2 class="pt-12 text-center">
				You don't have any {tabData.currentTab} yet.
			</h2>
			{#if Object.hasOwn(catalogTabTypes, tabData.currentTab)}
				<h3 class="pt-4 text-center">
					Head to the
					<a href="/catalog?tab={tabData.currentTab}">Catalog</a>
					to get some!
				</h3>
			{/if}
		{/if}
	</div>
</SidebarShell>
