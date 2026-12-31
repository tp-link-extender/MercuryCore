<script lang="ts">
	import { formatNumber } from "#lib/i18n.ts"
	import { m } from "#lib/paraglide/messages.js"
	import type { PageData } from "./$types"

	type Offer = NonNullable<PageData["asset"]["resale"]>["offers"][number]
	const { data, pending, buy, best, onresell }: {
		data: PageData
		pending: boolean
		buy(offer?: Offer): void
		best?: Offer
		onresell(): void
	} = $props()

	const market = $derived(data.asset.resale)
	const price = $derived(best ? BigInt(best.price) : data.asset.price)
	const itsFree = $derived(price === 0n)
</script>

<div class="purchase">
	{#if best || (data.asset.forSale && !data.owned)}
		<button class="btn btn-success" disabled={pending}
			aria-label={itsFree ? m.toolbox_get() : `${m.asset_buy_now()} ${data.currencySymbol} ${formatNumber(price)}`}
			onclick={() => buy(best)}>
			{#if itsFree}
				{m.toolbox_get()}
			{:else}
				<span>{data.currencySymbol}</span> {formatNumber(price)}
			{/if}
		</button>
	{:else if data.owned}
		<button class="btn owned" disabled>
			<fa fa-check aria-hidden="true"></fa>{m.toolbox_owned()}
		</button>
	{:else}
		<button class="btn btn-dark" disabled>{m.catalog_offsale()}</button>
	{/if}
	{#if market && data.owned}
		<a href="?tab=Resellers#your-copies"
			onclick={event => {
				if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
				event.preventDefault()
				onresell()
			}}>
			{m.limited_resell_items()}
		</a>
	{/if}
</div>

<style>
	.purchase { display: grid; gap: 6px; text-align: center; min-width: 0; }
	button.btn {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 5px;
		padding: 6px;
		min-height: 47px;
		font-weight: 650;
		font-size: 18px;
		overflow-wrap: anywhere;
	}
	button.owned { cursor: default; background: #28483f; color: #bee0d3; font-size: 15px; gap: 8px; }
	a { font-size: 14px; font-weight: 540; text-decoration: none; color: #c6adff; }
	a:hover { text-decoration: underline; }
	@media (max-width: 767px) {
		button.btn { min-height: 44px; font-size: 16px; }
		a { font-size: 13px; }
	}
</style>
