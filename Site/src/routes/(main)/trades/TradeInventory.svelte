<script lang="ts">
	import type { TradeCopy, TradeStock } from "economy/api"
	import { untrack } from "svelte"
	import { SvelteMap } from "svelte/reactivity"
	import Modal from "#components/Modal.svelte"
	import { linkedTabData } from "#components/TabData.ts"
	import TabNav from "#components/TabNav.svelte"
	import { inventoryTabTypes } from "#lib/assetTypes.ts"
	import { formatNumber } from "#lib/i18n.ts"
	import { ownedSerials, supportsLimited } from "#lib/limited.ts"
	import { m } from "#lib/paraglide/messages.js"
	import { tabLabel } from "#lib/tabLabel.ts"
	import { copyKey, type TradeAsset } from "#lib/trades.ts"
	import { page } from "$app/state"
	import TradeCard from "./TradeCard.svelte"

	const { own, stock, assets, copies, symbol, update }: {
		own: boolean
		stock: TradeStock[]
		assets: Map<number, TradeAsset>
		copies: TradeCopy[]
		symbol: string
		update(copies: TradeCopy[]): void
	} = $props()

	const tabs = Object.keys(inventoryTabTypes).filter(tab => supportsLimited(inventoryTabTypes[tab]))
	const canOpen = $derived(own || stock.some(row => row.Copies.length > 0))
	const batch = 24
	let modal: Modal
	let open = $state(false)
	let limit = $state(batch)
	let tabData = $state(untrack(() => linkedTabData(page.url.href, tabs, tabs[0])))
	const draft = new SvelteMap<string, TradeCopy>()
	const added = $derived(new Set(copies.map(copyKey)))
	const rows = $derived.by(() => {
		const result: { copy: TradeCopy; asset: TradeAsset; available: boolean }[] = []
		for (const row of stock) {
			const asset = assets.get(row.Asset)
			if (!asset || asset.type !== inventoryTabTypes[tabData.currentTab]) continue
			let index = 0
			for (const Serial of ownedSerials(row.Owned ?? row.Copies, limit + 1 - result.length)) {
				while (index < row.Copies.length && row.Copies[index].Last < Serial) index++
				const available = index < row.Copies.length && row.Copies[index].First <= Serial
				result.push({ asset, available, copy: { Asset: row.Asset, Serial } })
				if (result.length > limit) return result
			}
		}
		return result
	})

	function show(): void {
		draft.clear()
		limit = batch
		const [firstTab] = tabs
		tabData.currentTab = firstTab
		open = true
		modal.open()
	}

	function toggle(copy: TradeCopy): void {
		const key = copyKey(copy)
		if (!draft.delete(key)) draft.set(key, copy)
	}

	function add(): void {
		update([...copies, ...draft.values()])
		modal.close()
	}

	function remove(copy: TradeCopy): void {
		const key = copyKey(copy)
		update(copies.filter(item => copyKey(item) !== key))
	}
</script>

<div class="grid grid-cols-2 lg:grid-cols-3 gap-3">
	{#each copies as copy, num (copyKey(copy))}
		{const asset = $derived(assets.get(copy.Asset))}
		{#if asset}
			<TradeCard {asset} {copy} {num} total={copies.length} {symbol} onremove={() => remove(copy)} />
		{:else}
			<button type="button" class="btn btn-secondary" onclick={() => remove(copy)}>
				{m.trade_removed()} <fa fa-xmark></fa>
			</button>
		{/if}
	{/each}
	{#if canOpen}
		<button type="button" class="opener flex flex-col items-center justify-center gap-3 light-text" aria-haspopup="dialog" onclick={show}>
			<fa fa-plus class="text-3xl"></fa>
			<span>{m.trade_open_inventory()}</span>
		</button>
	{:else if !copies.length}
		<span class="col-span-full grey-text py-3">{m.trade_no_items()}</span>
	{/if}
</div>

<Modal bind:this={modal} title={m.nav_inventory()}
	class="h-full grid-rows-[auto_minmax(0,1fr)_auto]"
	style="--modal-width: 68rem; --modal-height: min(44rem, 88dvh)"
	onclose={() => { open = false; draft.clear() }}>
	{#if open}
		<div class="inventory grid min-h-0 gap-4 md:gap-7">
			<TabNav bind:tabData labelForTab={tabLabel} vertical ariaLabel={m.nav_inventory()} class="md:overflow-y-auto" />
			{#key tabData.currentTab}
				<div class="min-h-0 overflow-y-auto p-1">
					{#if rows.length}
						<div class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
							{#each rows.slice(0, limit) as row, num (copyKey(row.copy))}
								{const key = $derived(copyKey(row.copy))}
								<TradeCard asset={row.asset} copy={row.copy} num={num % batch} total={rows.length} {symbol}
									selected={draft.has(key)} included={added.has(key)} unavailable={!row.available}
									onpick={() => toggle(row.copy)} />
							{/each}
						</div>
						{#if rows.length > limit}
							<div class="flex justify-center pt-4">
								<button type="button" class="btn btn-secondary" onclick={() => limit += batch}>{m.trade_more()}</button>
							</div>
						{/if}
					{:else}
						<p class="grey-text text-center pt-12">{m.trade_no_limiteds()}</p>
					{/if}
				</div>
			{/key}
		</div>
	{/if}
	<footer class="flex items-center justify-end gap-4 border-t border-neutral-700 pt-4">
		<span class="text-sm" aria-live="polite">{m.trade_count({ count: formatNumber(draft.size) })}</span>
		<button type="button" class="btn btn-primary" disabled={!draft.size} onclick={add}>{m.trade_add()}</button>
	</footer>
</Modal>

<style>
	.opener {
		min-height: 14rem;
		border: 2px dotted var(--accent2);
		border-radius: var(--rounding);
		background: transparent;
		cursor: pointer;
		font: inherit;
	}
	.opener:hover, .opener:focus-visible {
		border-color: hsl(var(--hue) 85 60);
		background: var(--accent);
	}
	.inventory {
		grid-template-columns: 9.25rem minmax(0, 1fr);
		grid-template-rows: minmax(0, 1fr);
	}
	@media (max-width: 767px) {
		.inventory {
			grid-template-columns: minmax(0, 1fr);
			grid-template-rows: auto minmax(0, 1fr);
		}
	}
</style>
