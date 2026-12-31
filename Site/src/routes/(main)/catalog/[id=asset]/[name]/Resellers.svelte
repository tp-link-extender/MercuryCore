<script lang="ts">
	import type { ResaleAction } from "economy/api"
	import CurrencyAmount from "#components/CurrencyAmount.svelte"
	import User from "#components/User.svelte"
	import { maxAssetPrice } from "#lib/assetPrice.ts"
	import { formatDateTime, formatNumber } from "#lib/i18n.ts"
	import { ownedSerials } from "#lib/limited.ts"
	import { m } from "#lib/paraglide/messages.js"
	import type { PageData } from "./$types"

	type Market = NonNullable<PageData["asset"]["resale"]>
	const { market, assetName, symbol, pending, buy, submit }: {
		market: Market
		assetName: string
		symbol: string
		pending: boolean
		buy(offer: Market["offers"][number]): void
		submit(serial: number, change: ResaleAction): Promise<void>
	} = $props()

	const batchSize = 25
	let limit = $state(batchSize)
	const serials = $derived(ownedSerials(market.copies, limit + 1))
	const listed = $derived(new Map(market.offers.filter(o => o.mine).map(o => [o.serial, o])))
</script>

{#snippet price(amount: number)}
	<strong class="text-emerald-600">
		{#if amount === 0}{m.toolbox_free()}{:else}<CurrencyAmount {amount} {symbol} compact />{/if}
	</strong>
{/snippet}

{#snippet cancelListing(offer: Market["offers"][number], description: string)}
	<button class="btn btn-secondary" disabled={pending}
		aria-describedby={description}
		onclick={() => submit(offer.serial, { action: "cancelResale", listing: offer.id })}>
		{m.limited_cancel()}
	</button>
{/snippet}

<div class="light-text flex flex-col gap-5 pb-12">
	{#if market.copies.length}
		<section class="flex flex-col gap-3">
			<h3 id="your-copies" tabindex="-1" class="text-xl font-bold">{m.limited_your_copies()}</h3>
			<ul class="grid list-none gap-2 pl-0">
				{#each serials.slice(0, limit) as serial (serial)}
					{const offer = $derived(listed.get(serial))}
					<li class="copy bg-a rounded flex flex-wrap items-center justify-between gap-3 px-4 py-3">
						<div id="copy-{serial}" class="flex min-w-0 flex-wrap items-center gap-2">
							<span>{assetName}</span>
							<span class="serial">{m.limited_serial({ number: formatNumber(serial) })}</span>
							{#if offer}
								<span class="reselling rounded px-2 py-1 text-xs">{m.limited_reselling()}</span>
							{/if}
						</div>
						{#if offer}
							<div class="listing flex flex-wrap items-center gap-3">
								{@render price(offer.price)}
								{@render cancelListing(offer, `copy-${serial}`)}
							</div>
						{:else if market.reserved.includes(serial)}
							<span class="grey-text">{m.trade_reserved()}</span>
						{:else if market.canSell}
							<form class="listing flex flex-wrap items-center gap-3" onsubmit={event => {
								event.preventDefault()
								const price = Number(new FormData(event.currentTarget).get("price"))
								submit(serial, { action: "listCopy", price })
							}}>
								<label class="flex flex-wrap items-center gap-2">
									{m.limited_asking_price()}
									<input type="number" name="price" min="0" max={maxAssetPrice} required
										aria-describedby="copy-{serial}" class="w-40" />
								</label>
								<button class="btn btn-primary min-w-36" disabled={pending} aria-describedby="copy-{serial}">
									{m.limited_list()}
								</button>
							</form>
						{/if}
					</li>
				{/each}
			</ul>
			{#if serials.length > limit}
				<button class="btn btn-secondary self-center" onclick={() => limit += batchSize}>
					{m.limited_more_copies()}
				</button>
			{/if}
		</section>
	{/if}

	<section class="flex flex-col gap-3">
		<h3 class="text-xl font-bold">{m.limited_resellers()}</h3>
		{#if !market.canSell}
			<p class="grey-text">{market.opensAt
				? m.limited_resale_opens({ time: formatDateTime(market.opensAt, undefined, "UTC") })
				: m.limited_resale_wait()}</p>
		{:else if !market.offers.length}
			<p class="grey-text">{m.limited_resale_empty()}</p>
		{:else}
			<ul class="list-none pl-0">
				{#each market.offers as offer (offer.id)}
					<li class={["seller", { mine: offer.mine }]}>
						<div class="identity flex items-center gap-2">
							{#if offer.seller}
								<User user={offer.seller} full thin size="2.5rem" bg="accent" />
								{#if offer.mine}<small class="<md:hidden">{m.search_you()}</small>{/if}
							{:else}
								{m.asset_unknown_owner()}
							{/if}
						</div>
						<span id="resale-{offer.serial}" class="serial">{m.limited_serial({ number: formatNumber(offer.serial) })}</span>
						{@render price(offer.price)}
						{#if offer.mine}
							{@render cancelListing(offer, `resale-${offer.serial}`)}
						{:else}
							<button class="btn btn-success" aria-describedby="resale-{offer.serial}" disabled={pending} onclick={() => buy(offer)}>
								{offer.price === 0 ? m.toolbox_get() : m.asset_buy_now()}
							</button>
						{/if}
					</li>
				{/each}
			</ul>
		{/if}
	</section>
</div>

<style>
	.copy { border: 1px solid #2b2a30; overflow-wrap: anywhere; font-weight: 550; }
	.copy:focus-within { border-color: #675182; }
	.listing { margin-inline-start: auto; }
	.reselling { background: #412d60; color: #e0ceff; }
	.serial { color: #bdcffb; background: #20345b; border-radius: var(--rounding); font-size: 12px; font-weight: 600; padding: 3px 7px; justify-self: start; }
	.seller {
		display: grid;
		align-items: center;
		gap: 12px;
		grid-template-columns: minmax(0, 1fr) 19% minmax(max-content, 10em) 8.1em;
		padding: 10px;
		font-size: 15px;
		border-bottom: 1px solid #2b2a30;
	}
	.seller:last-child { border: none; }
	.seller:hover { background: #282331; }
	.seller.mine { background: #211b2c; }
	@media (min-width: 768px) {
		.seller .serial { justify-self: end; }
	}
	.seller strong { justify-self: end; padding-right: 12px; }
	.seller .btn { padding: 6px; min-height: 36px; font-size: 14px; }
	.identity { font-weight: 570; overflow-wrap: anywhere; }
	.identity small { color: #bda3ed; font-weight: 510; }
	@media (max-width: 767px) {
		.listing { width: 100%; justify-content: space-between; gap: 8px; }
		.listing label { flex: 1; min-width: 6rem; gap: 5px; }
		.listing input { font-size: 16px; width: 100%; min-width: 0; }
		.listing .btn { min-width: 6rem; }
		.seller {
			grid-template-columns: minmax(0, 1fr) max-content 5.5rem;
			gap: 2px 8px;
			padding-inline: 4px;
		}
		.seller .serial { grid-area: 2/1; padding: 0 0 0 3rem; background: none; color: var(--grey-text); font-weight: 450; }
		.seller strong { grid-area: 1/2/3; padding: 0; font-size: 14px; }
		.seller .btn { grid-area: 1/3/3; font-size: 13px; padding: 5px; }
		.identity :global(span) { font-size: 14px; }
	}
	@media (max-width: 360px) {
		.seller { grid-template-columns: minmax(0, 1fr) max-content; }
		.seller strong { grid-area: 1/2; justify-self: center; }
		.seller .btn { grid-area: 2/2; }
	}
</style>
