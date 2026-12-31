<script lang="ts">
	import { formatNumber } from "#lib/i18n.ts"
	import { m } from "#lib/paraglide/messages.js"
	import type { PageData } from "./$types"

	type Offer = NonNullable<PageData["asset"]["resale"]>["offers"][number]
	const { assetName, balance, symbol, pending, onconfirm }: {
		assetName: string
		balance?: bigint
		symbol: string
		pending: boolean
		onconfirm(offer: Offer): void
	} = $props()

	let popover: HTMLDivElement
	let selected = $state<Offer>()

	export function open(offer: Offer): void {
		selected = offer
		popover.showPopover()
	}
</script>

<div bind:this={popover} popover="auto" class="light-text p-5 w-112 max-w-95vw">
	{#if selected}
		{const offer = $derived(selected)}
		<h3 class="text-lg font-bold pb-2">{m.asset_purchase_title({ name: assetName })}</h3>
		{const details = $derived({
			serial: formatNumber(offer.serial),
			name: assetName,
			seller: offer.seller?.username ?? m.asset_unknown_owner(),
		})}
		<p class="pb-4">{offer.price === 0 ? m.limited_get_confirm(details) : m.limited_buy_confirm({
			...details,
			price: formatNumber(offer.price),
			symbol,
		})}</p>
		{#if offer.price > 0 && balance === undefined}
			<p>{m.economy_balance_unavailable()}</p>
		{:else if (balance ?? 0n) < BigInt(offer.price)}
			<p>{m.asset_insufficient_funds()}</p>
		{:else}
			<button class="btn btn-success" disabled={pending}
				onclick={() => {
					popover.hidePopover()
					onconfirm(offer)
				}}>
				{offer.price === 0 ? m.toolbox_get() : m.asset_buy_now()}
			</button>
		{/if}
		<button class="btn btn-cancel btn-dark" onclick={() => popover.hidePopover()}>{m.comment_cancel()}</button>
	{/if}
</div>
