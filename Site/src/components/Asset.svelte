<script lang="ts">
	// A catalog item component, used in the catalog and inventory pages.

	import type { Snippet } from "svelte"
	import CurrencyAmount from "#components/CurrencyAmount.svelte"
	import LimitedBadge from "#components/LimitedBadge.svelte"
	import fade from "#lib/fade.ts"
	import { formatNumber } from "#lib/i18n.ts"
	import { m } from "#lib/paraglide/messages.js"
	import { encode } from "#lib/urlName.ts"

	const {
		asset,
		children,
		preview,
		priceLabel,
		serial,
		catalog = false,
		num,
		showPrice = true,
		total,
		symbol
	}: {
		asset: {
			forSale?: boolean
			iconVersion: string
			limited?: boolean
			resale?: boolean
			id: number
			name: string
			price?: number | bigint
			rtv?: number
		}
		catalog?: boolean
		children?: Snippet
		/** A self-contained card for the Studio dock. */
		preview?: string
		priceLabel?: string
		serial?: number
		num: number
		showPrice?: boolean
		total: number
		symbol: string
	} = $props()

	const assetUrl = $derived(`/catalog/${asset.id}/${encode(asset.name)}`)
</script>

<svelte:element
	this={preview ? "article" : "a"}
	in:fade|global={{ num, total }}
	href={preview ? undefined : assetUrl}
	title={preview ? asset.name : undefined}
	class={["card bg-a h-full no-underline", catalog ? "px-4 pt-4 pb-3" : "p-4"]}>
	<div class="text-center pb-4">
		<div class="relative inline-block w-85% align-top">
			<img
				src={preview ?? `${assetUrl}/icon?v=${asset.iconVersion}`}
				loading="lazy"
				alt={asset.name}
				class={["w-full block", catalog && "aspect-square object-contain"]} />
			{#if asset.limited}<LimitedBadge {serial} />{/if}
		</div>
	</div>
	<p class={{ "flex-1 pb-0": catalog }}>{asset.name}</p>
	{#if asset.limited && asset.rtv != null}
		<p class="pt-1 pb-0">
			{m.rtv()} <CurrencyAmount {symbol} amount={asset.rtv} compact />
		</p>
	{:else if priceLabel}
		<p class="grey-text pt-1 pb-0">{priceLabel}</p>
	{:else if showPrice && catalog && asset.forSale === false}
		<p class="grey-text pt-1 pb-0">{m.catalog_offsale()}</p>
	{:else if showPrice && asset.price != null}
		<p class={["text-emerald-600", catalog && "pt-1 pb-0"]}>
			{#if asset.resale}{m.limited_best_price()} {/if}
			{#if asset.resale && (asset.price === 0 || asset.price === 0n)}
				{m.toolbox_free()}
			{:else}
				{symbol}{formatNumber(asset.price)}
			{/if}
		</p>
	{/if}
	{#if preview}
		{@render children?.()}
	{/if}
</svelte:element>

<style>
	.card {
		border: 1px solid var(--accent2);
		transition: 0.3s;
		&:hover {
			background: var(--darker) !important;
		}
	}
</style>
