<script lang="ts">
	import ItemLink from "#components/ItemLink.svelte"
	import { formatNumber } from "#lib/i18n.ts"
	import { m } from "#lib/paraglide/messages.js"
	import type { CatalogAsset } from "#lib/server/db/catalog.ts"

	const { assets, creators, symbol }: {
		assets: CatalogAsset[]
		creators: Map<number, string>
		symbol: string
	} = $props()
</script>

<div class="grid gap-x-4 gap-y-5 grid-cols-2 sm:grid-cols-3 lg:grid-cols-5">
	{#each assets as asset, num (asset.id)}
		<ItemLink {asset} {num} total={assets.length} creator={creators.get(asset.id)}>
			{#if asset.forSale}
				<span class="text-emerald-600 text-sm">{symbol}{formatNumber(asset.price)}</span>
			{:else}
				<span class="grey-text text-sm">{m.catalog_offsale()}</span>
			{/if}
		</ItemLink>
	{/each}
</div>
