<script lang="ts">
	import type { TradeCopy } from "economy/api"
	import Asset from "#components/Asset.svelte"
	import CurrencyAmount from "#components/CurrencyAmount.svelte"
	import { formatNumber } from "#lib/i18n.ts"
	import { m } from "#lib/paraglide/messages.js"
	import type { TradeAsset } from "#lib/trades.ts"
	import { encode } from "#lib/urlName.ts"

	const {
		asset,
		copy,
		num,
		total,
		symbol,
		selected = false,
		included = false,
		unavailable = false,
		onpick,
		onremove,
	}: {
		asset: TradeAsset
		copy: TradeCopy
		num: number
		total: number
		symbol: string
		selected?: boolean
		/** Whether the copy is already part of the trade. */
		included?: boolean
		unavailable?: boolean
		/** Makes the whole card a button for picking the copy, instead of showing its value and a remove button. */
		onpick?(): void
		onremove?(): void
	} = $props()

	const serial = $derived(formatNumber(copy.Serial))
</script>

<Asset catalog {symbol} {num} {total} showPrice={false}
	asset={{ ...asset, iconVersion: "", limited: true }}
	preview="/catalog/{asset.id}/{encode(asset.name)}/icon"
	serial={copy.Serial}>
	{#if onpick}
		<button type="button" class={["pick", { selected }]}
			disabled={unavailable || included}
			aria-pressed={selected}
			aria-label={m.limited_owned_copy({ name: asset.name, number: serial })}
			onclick={onpick}>
			{#if selected}
				<span class="mark"><fa fa-check></fa></span>
			{:else if included || unavailable}
				<span class="bg-a rounded px-2 py-1 text-xs light-text">{included ? m.trade_added() : m.trade_copy_unavailable()}</span>
			{/if}
		</button>
	{:else}
		<span class="pt-1"><CurrencyAmount {symbol} amount={asset.value} compact /></span>
		<button type="button" class="remove bg-a light-text" aria-label={m.trade_remove_copy({ name: asset.name, number: serial })}
			onclick={onremove}>
			<fa fa-xmark></fa>
		</button>
	{/if}
</Asset>

<style>
	.pick {
		position: absolute;
		inset: 0;
		display: flex;
		justify-content: flex-end;
		align-items: flex-start;
		padding: 0.5rem;
		background: transparent;
		border: none;
		border-radius: inherit;
		cursor: pointer;
	}
	.pick:disabled {
		cursor: default;
		background: rgb(0 0 0 / 42%);
	}
	.selected {
		background: hsl(var(--hue) 85 55 / 0.15);
		outline: 2px solid hsl(var(--hue) 85 60);
	}
	.mark, .remove {
		display: grid;
		place-items: center;
		border-radius: 50%;
		width: 1.75rem;
		height: 1.75rem;
	}
	.mark, .remove:hover {
		background: hsl(var(--hue) 85 55);
		color: white;
	}
	.remove {
		position: absolute;
		top: 0.5rem;
		right: 0.5rem;
		cursor: pointer;
		border: 1px solid var(--accent2);
	}
</style>
