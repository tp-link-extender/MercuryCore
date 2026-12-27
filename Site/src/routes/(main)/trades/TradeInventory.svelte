<script lang="ts">
	import type { TradeCopy, TradeStock } from "economy/api"
	import { untrack } from "svelte"
	import { SvelteMap } from "svelte/reactivity"
	import Asset from "#components/Asset.svelte"
	import CurrencyAmount from "#components/CurrencyAmount.svelte"
	import { linkedTabData } from "#components/TabData.ts"
	import TabNav from "#components/TabNav.svelte"
	import { inventoryTabTypes } from "#lib/assetTypes.ts"
	import { formatNumber } from "#lib/i18n.ts"
	import { ownedSerials, supportsLimited } from "#lib/limited.ts"
	import { m } from "#lib/paraglide/messages.js"
	import { tabLabel } from "#lib/tabLabel.ts"
	import { copyKey, type TradeAsset } from "#lib/trades.ts"
	import { encode } from "#lib/urlName.ts"
	import { page } from "$app/state"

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
	let dialog: HTMLDialogElement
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
		dialog.showModal()
	}

	function toggle(copy: TradeCopy): void {
		const key = copyKey(copy)
		if (!draft.delete(key)) draft.set(key, copy)
	}

	function add(): void {
		update([...copies, ...draft.values()])
		dialog.close()
	}
</script>

{#snippet card(asset: TradeAsset, copy: TradeCopy, num: number, total: number, picking: boolean, unavailable = false)}
	{const key = $derived(copyKey(copy))}
	{const serial = $derived(formatNumber(copy.Serial))}
	{const selected = $derived(draft.has(key))}
	{const included = $derived(added.has(key))}
	<Asset catalog {symbol} {num} {total} showPrice={false}
		asset={{ ...asset, iconVersion: "", limited: true }}
		preview="/catalog/{asset.id}/{encode(asset.name)}/icon"
		serial={copy.Serial}>
		{#if picking}
			<button type="button" class={["pick", { selected }]}
				disabled={unavailable || included}
				aria-pressed={selected}
				aria-label={m.limited_owned_copy({ name: asset.name, number: serial })}
				onclick={() => toggle(copy)}>
				{#if selected}
					<span class="mark"><fa fa-check></fa></span>
				{:else if included || unavailable}
					<span class="bg-a rounded px-2 py-1 text-xs light-text">{included ? m.trade_added() : m.trade_copy_unavailable()}</span>
				{/if}
			</button>
		{:else}
			<span class="pt-1"><CurrencyAmount {symbol} amount={asset.value} compact /></span>
			<button type="button" class="remove bg-a light-text" aria-label={m.trade_remove_copy({ name: asset.name, number: serial })}
				onclick={() => update(copies.filter(item => copyKey(item) !== key))}>
				<fa fa-xmark></fa>
			</button>
		{/if}
	</Asset>
{/snippet}

<div class="grid grid-cols-2 lg:grid-cols-3 gap-3">
	{#each copies as copy, num (copyKey(copy))}
		{const asset = $derived(assets.get(copy.Asset))}
		{#if asset}
			{@render card(asset, copy, num, copies.length, false)}
		{:else}
			<button type="button" class="btn btn-secondary" onclick={() => update(copies.filter(item => copyKey(item) !== copyKey(copy)))}>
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

<dialog bind:this={dialog} closedby="any" aria-label={m.nav_inventory()} class="light-text"
	onpointerdown={event => { if (event.target === dialog) dialog.close() }}
	onclose={() => { open = false; draft.clear() }}>
	<div class="flex flex-col h-full gap-5 p-4 sm:p-6">
		<header class="flex items-center justify-between gap-3">
			<h2>{m.nav_inventory()}</h2>
			<button type="button" class="grid size-10 place-items-center border-none bg-transparent p-0 light-text cursor-pointer hover:opacity-75"
				aria-label={m.common_close()} onclick={() => dialog.close()}>
				<fa fa-xmark class="text-2xl" aria-hidden="true"></fa>
			</button>
		</header>
		{#if open}
			<div class="inventory grid flex-1 min-h-0 gap-4 md:gap-7">
				<TabNav bind:tabData labelForTab={tabLabel} vertical ariaLabel={m.nav_inventory()} class="md:overflow-y-auto" />
				{#key tabData.currentTab}
					<div class="min-h-0 overflow-y-auto p-1">
						{#if rows.length}
							<div class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
								{#each rows.slice(0, limit) as row, num (copyKey(row.copy))}
									{@render card(row.asset, row.copy, num % batch, rows.length, true, !row.available)}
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
	</div>
</dialog>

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
	dialog {
		width: min(68rem, 94vw);
		height: min(44rem, 88dvh);
		background: var(--background);
		border: 1px solid var(--accent2);
		border-radius: var(--rounding);
		padding: 0;
		overflow: hidden;
	}
	dialog::backdrop {
		background: rgb(0 0 0 / 65%);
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
