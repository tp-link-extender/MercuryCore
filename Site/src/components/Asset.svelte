<script lang="ts">
	// A catalog item component, used in the catalog and inventory pages.

	import fade from "#lib/fade.ts"
	import { m } from "#lib/paraglide/messages.js"
	import { encode } from "#lib/urlName.ts"

	const {
		asset,
		catalog = false,
		num,
		showPrice = true,
		total,
		symbol
	}: {
		asset: {
			forSale?: boolean
			iconVersion: string
			id: number
			name: string
			price: number | bigint
		}
		catalog?: boolean
		num: number
		showPrice?: boolean
		total: number
		symbol: string
	} = $props()

	const assetUrl = $derived(`/catalog/${asset.id}/${encode(asset.name)}`)
</script>

<a
	in:fade|global={{ num, total }}
	href={assetUrl}
	class={["card bg-a h-full no-underline", catalog ? "px-4 pt-4 pb-3" : "p-4"]}>
	<div class="text-center pb-4">
		<img
			src="{assetUrl}/icon?v={asset.iconVersion}"
			loading="lazy"
			alt={asset.name}
			class={["w-85%", catalog && "inline-block aspect-square object-contain"]} />
	</div>
	<p class={{ "flex-1 pb-0": catalog }}>{asset.name}</p>
	{#if catalog && asset.forSale === false}
		<p class="grey-text pt-1 pb-0">{m.catalog_offsale()}</p>
	{:else if showPrice}
		<p class={["text-emerald-600", catalog && "pt-1 pb-0"]}>{symbol}{asset.price}</p>
	{/if}
</a>

<style>
	.card {
		border: 1px solid var(--accent2);
		transition: 0.3s;
		&:hover {
			background: var(--darker) !important;
		}
	}
</style>
