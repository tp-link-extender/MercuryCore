<script lang="ts">
	import { untrack } from "svelte"
	import Asset from "#components/Asset.svelte"
	import Head from "#components/Head.svelte"
	import SidebarShell from "#components/SidebarShell.svelte"
	import TabData from "#components/TabData.ts"
	import { catalogTabTypes } from "#lib/assetTypes.ts"
	import { m } from "#lib/paraglide/messages.js"
	import { tabLabel } from "#lib/tabLabel.ts"
	import { emptyMessage } from "../character/emptyMessage.ts"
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

<Head name={data.siteName} title={m.nav_inventory()} />

<h1 class="ctnr pb-8">{m.nav_inventory()}</h1>

<SidebarShell bind:tabData labelForTab={tabLabel} syncUrl>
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
</SidebarShell>
