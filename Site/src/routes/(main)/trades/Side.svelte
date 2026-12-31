<script lang="ts">
	
	import type { TradeSide, TradeStock } from "economy/api"
	import CurrencyAmount from "#components/CurrencyAmount.svelte"
	import LimitedBadge from "#components/LimitedBadge.svelte"
	import SerialBadge from "#components/SerialBadge.svelte"
	import { maxAssetPrice } from "#lib/assetPrice.ts"
	import { formatNumber } from "#lib/i18n.ts"
	import { m } from "#lib/paraglide/messages.js"
	import { copyKey, itemValue, type TradeAsset } from "#lib/trades.ts"
import { tooltip } from "#lib/ui/tooltip.ts"
	import { encode } from "#lib/urlName.ts"
	import TradeInventory from "./TradeInventory.svelte"

	const { side, heading, assets, symbol, stock, update, balance, own = false }: {
		side: TradeSide
		heading: string
		assets: Map<number, TradeAsset>
		symbol: string
		stock?: TradeStock[]
		update?(side: TradeSide): void
		balance?: bigint
		own?: boolean
	} = $props()

	let limit = $state(24)
	const value = $derived(itemValue(side, assets))
	const money = (n: number | bigint): string => `${symbol}${formatNumber(n)}`
</script>

<section class="flex min-w-0 flex-col gap-3">
	<h3 class="text-xl">{heading}</h3>
	{#if stock}
		<TradeInventory {own} {stock} {assets} {symbol} copies={side.Copies} update={Copies => update?.({ ...side, Copies })} />
	{:else}
		<div class="flex flex-col gap-2">
			{#each side.Copies.slice(0, limit) as copy (copyKey(copy))}
				{const asset = $derived(assets.get(copy.Asset))}
				{#if asset}
					{const url = $derived(`/catalog/${asset.id}/${encode(asset.name)}`)}
					<a href={url} class="bg-a light-text flex items-center gap-3 rounded p-3 no-underline">
						<span class="relative w-18 shrink-0">
							<img src="{url}/icon" alt="" class="block aspect-square w-full object-contain" loading="lazy" />
							<LimitedBadge />
						</span>
						<span class="flex min-w-0 flex-1 flex-col items-start gap-1">
							<span class="block break-words">{asset.name}</span>
							<SerialBadge serial={copy.Serial} />
						</span>
						<CurrencyAmount {symbol} amount={asset.value} compact />
					</a>
				{:else}
					<span class="grey-text">{m.trade_removed()}</span>
				{/if}
			{/each}
			{#if side.Copies.length > limit}
				<button type="button" class="btn btn-secondary" onclick={() => limit += 24}>{m.trade_more()}</button>
			{/if}
		</div>
	{/if}
	{#if balance != null}
		<span class="grey-text text-sm">{m.trade_balance({ amount: money(balance > 0n ? balance - 1n : 0n) })}</span>
	{/if}
	<div class="flex-1"></div>
	<div class="flex justify-between gap-2">
		<span {@attach tooltip} data-tooltip={m.rtv_name()}>{m.rtv()}</span>
		<span class="tabular-nums">{value == null ? "—" : money(value)}</span>
	</div>
	{#if stock}
		<label class="flex items-center justify-between gap-2">
			<span>{m.trade_currency()} ({symbol})</span>
			<input class="min-w-0 w-42" type="number" min="0" max={maxAssetPrice} step="1"
				value={side.Currency} oninput={event => update?.({ ...side, Currency: Number(event.currentTarget.value) })} />
		</label>
	{:else}
		<div class="flex justify-between gap-2">
			<span>{m.trade_currency()}</span>
			<span class="tabular-nums">{money(side.Currency)}</span>
		</div>
	{/if}
	<div class="flex justify-between gap-2 border-t border-neutral-700 pt-3 text-lg font-bold">
		<span>{m.trade_total()}</span>
		{#if value == null}
			<span>—</span>
		{:else}
			<CurrencyAmount {symbol} amount={value + side.Currency} compact />
		{/if}
	</div>
</section>
