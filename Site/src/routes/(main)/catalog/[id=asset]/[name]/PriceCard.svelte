<script lang="ts">
	import { formatNumber } from "#lib/i18n.ts"
	import { m } from "#lib/paraglide/messages.js"
	import type { PageData } from "./$types"

	type Offer = NonNullable<PageData["asset"]["resale"]>["offers"][number]
	const { data, pending, buy, onownbest, onresell }: {
		data: PageData
		pending: boolean
		buy(offer: Offer): void
		/** The cheapest copy is the user's own, so it can't be bought. */
		onownbest(): void
		onresell(): void
	} = $props()

	const market = $derived(data.asset.resale)
	const itsFree = $derived(data.asset.price === 0n)
	const best = $derived(market?.offers[0])
	const bestToBuy = $derived(market?.offers.find(offer => !offer.mine && offer.price === best?.price))
	const showResellLink = $derived(market && data.owned && !market.offers.some(offer => offer.mine))
</script>

<div class={["card light-text p-4", { "min-w-52": best || !data.asset.forSale, "gap-2": best }]}>
	{#if best}
		<span class="flex justify-between gap-4">
			<strong>{m.limited_best_price()}</strong>
			<strong class="text-emerald-600">{#if itsFree}{m.toolbox_free()}{:else}{data.currencySymbol}{formatNumber(best.price)}{/if}</strong>
		</span>
		<button class="btn btn-success w-full text-xl font-bold" disabled={pending}
			onclick={() => bestToBuy ? buy(bestToBuy) : onownbest()}>
			{itsFree ? m.toolbox_get() : m.asset_buy_now()}
		</button>
	{:else if data.asset.forSale}
		{#if itsFree}
			<b class="pb-2">{m.toolbox_free()}</b>
		{:else}
			<span class="text-emerald-600">
				{data.currencySymbol}
				{formatNumber(data.asset.price)}
			</span>
		{/if}
		{#if !data.owned}
			<button
				popovertarget="buy"
				class="btn btn-success">
				<strong class="text-xl">
					{itsFree ? m.toolbox_get() : m.asset_buy_now()}
				</strong>
			</button>
		{:else}
			<strong
				class="btn btn-dark bg-a3 pointer-events-none text-xl">
				{m.toolbox_owned()}
			</strong>
		{/if}
	{:else}
		<button class="btn w-full disabled:bg-neutral-700 disabled:text-neutral-300 disabled:cursor-not-allowed" disabled>
			<strong class="text-xl">{m.catalog_offsale()}</strong>
		</button>
	{/if}
	{#if showResellLink}
		<a class={["text-sm text-center no-underline", !best && "pt-2"]} href="?tab=Resellers#your-copies"
			onclick={event => {
				if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
				event.preventDefault()
				onresell()
			}}>
			{m.limited_resell_items()}
		</a>
	{/if}
</div>
