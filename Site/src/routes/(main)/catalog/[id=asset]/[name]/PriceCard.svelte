<script lang="ts">
	import EllipsisMenu from "#components/EllipsisMenu.svelte"
	import { formatNumber } from "#lib/i18n.ts"
	import { m } from "#lib/paraglide/messages.js"
	import type { PageData } from "./$types"

	type Offer = NonNullable<PageData["asset"]["resale"]>["offers"][number]
	const { data, pending, buy, best, canEdit, onresell }: {
		data: PageData
		canEdit: boolean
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
	{#if canEdit}
		<EllipsisMenu>
			<ul class="menu">
				<li>
					<a class="btn" href="/catalog/{data.asset.id}/{data.slug}/settings">
						<fa fa-sliders aria-hidden="true"></fa>{m.nav_settings()}
					</a>
				</li>
			</ul>
		</EllipsisMenu>
	{/if}
	{#if market && data.owned}
		<a class="resell" href="?tab=Resellers#your-copies"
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
	.purchase {
		display: grid;
		grid-template-columns: minmax(var(--purchase-width, 10.5rem), 1fr);
		gap: 6px 10px;
		text-align: center;
	}
	.purchase :global(.dropdown) { grid-column: 2; }
	.purchase :global(.dropdown-trigger) {
		width: 47px;
		height: 100%;
		border-radius: var(--rounding);
		background: var(--accent1);
	}
	.purchase :global(.dropdown-content) { transition-property: opacity; }
	.menu {
		--grey-text: var(--light-text);
		padding: 6px;
		background: var(--accent1);
		border-radius: var(--rounding-md);
		box-shadow: 0 6px 22px #0007;
	}
	.menu .btn { display: flex; align-items: center; gap: 10px; padding: 11px; font-weight: 550; color: var(--light-text); }
	.menu .btn:hover, .purchase :global(.dropdown-trigger:hover) { background: #282331; }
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
	.resell { grid-column: 1; font-size: 14px; font-weight: 540; text-decoration: none; color: #c6adff; }
	.resell:hover { text-decoration: underline; }
	@media (max-width: 767px) {
		button.btn { min-height: 44px; font-size: 16px; }
		.purchase :global(.dropdown-trigger) { width: 44px; }
		.resell { font-size: 13px; }
	}
</style>
