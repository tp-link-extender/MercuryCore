<script lang="ts">
	import type { ResaleAction } from "economy/api"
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

{#snippet cancelListing(offer: Market["offers"][number], description: string)}
	<button class="btn btn-secondary min-w-36" disabled={pending}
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
					<li class="bg-a rounded flex flex-wrap items-center justify-between gap-3 px-4 py-3">
						<div class="flex min-w-0 flex-wrap items-center gap-2">
							<span id="copy-{serial}">{m.limited_owned_copy({ name: assetName, number: formatNumber(serial) })}</span>
							{#if offer}
								<span class="reselling rounded px-2 py-1 text-xs text-white">{m.limited_reselling()}</span>
							{/if}
						</div>
						{#if offer}
							<div class="flex flex-wrap items-center gap-3">
								<span class="text-emerald-600">{offer.price === 0 ? m.toolbox_free() : `${symbol}${formatNumber(offer.price)}`}</span>
								{@render cancelListing(offer, `copy-${serial}`)}
							</div>
						{:else if market.reserved.includes(serial)}
							<span class="grey-text">{m.trade_reserved()}</span>
						{:else if market.canSell}
							<form class="flex flex-wrap items-center gap-3" onsubmit={event => {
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
			<ul class="grid gap-2 list-none pl-0">
				{#each market.offers as offer (offer.id)}
					<li class="bg-a rounded flex flex-wrap items-center gap-4 p-4">
						<div class="flex-1 min-w-32">
							{#if offer.seller}
								<User user={offer.seller} full thin size="2.5rem" bg="accent" />
							{:else}
								{m.asset_unknown_owner()}
							{/if}
						</div>
						<span id="resale-{offer.serial}" class="grey-text">{m.limited_serial({ number: formatNumber(offer.serial) })}</span>
						<strong class="text-emerald-600">{offer.price === 0 ? m.toolbox_free() : `${symbol}${formatNumber(offer.price)}`}</strong>
						{#if offer.mine}
							{@render cancelListing(offer, `resale-${offer.serial}`)}
						{:else}
							<button class="btn btn-success min-w-36" disabled={pending} onclick={() => buy(offer)}>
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
	.reselling {
		background: hsl(var(--hue) 85 55);
	}
</style>
