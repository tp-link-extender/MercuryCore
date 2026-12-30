<script lang="ts">
	import type { TradeRequest, TradeSide } from "economy/api"
	import { untrack } from "svelte"
	import { m } from "#lib/paraglide/messages.js"
	import { validTrade } from "#lib/trades.ts"
	import type { PageData } from "./$types"
	import Side from "./Side.svelte"

	const { data, pending, submit }: {
		data: PageData
		pending: boolean
		submit(change: TradeRequest): Promise<void>
	} = $props()

	const initial = (side?: TradeSide): TradeSide => side ?? { Copies: [], Currency: 0 }
	let give = $state(untrack(() => initial(data.previous?.Receive)))
	let receive = $state(untrack(() => initial(data.previous?.Give)))
	let review = $state(false)
	const valid = $derived(validTrade(give, receive))
	const affordable = $derived(!give.Currency || give.Currency < data.available)
	const missing = $derived([...give.Copies, ...receive.Copies].some(item => !data.assets.has(item.Asset)))

	function send(): void {
		if (!data.partner || !valid || !affordable || missing || pending) return
		if (!review) {
			review = true
			return
		}
		const terms = { Give: $state.snapshot(give), Receive: $state.snapshot(receive) }
		submit(data.previous
			? { Action: "counter", ID: data.previous.ID, ...terms }
			: { Action: "offer", Other: data.partner.id, ...terms })
	}
</script>

{#if data.partner}
	<div class="flex flex-wrap items-center justify-between gap-2">
		<h2>{m.trade_with({ username: data.partner.username })}</h2>
		<a class="no-underline" href="/trades">{m.trade_back()}</a>
	</div>
	<form class="flex min-w-0 flex-col gap-4" onsubmit={event => { event.preventDefault(); send() }}>
		{#if review}
			<strong>{m.trade_review_question()}</strong>
		{/if}
		<div class="grid gap-6 md:grid-cols-2">
			<Side own side={give} stock={review ? undefined : data.mine} update={side => give = side}
				balance={review ? undefined : data.available} heading={m.trade_give()} assets={data.assets} symbol={data.currencySymbol} />
			<Side side={receive} stock={review ? undefined : data.theirs} update={side => receive = side}
				heading={m.trade_receive()} assets={data.assets} symbol={data.currencySymbol} />
		</div>
		{#if data.previous}<div>{m.trade_replaces()}</div>{/if}
		{#if missing}
			<span role="alert" class="text-red-500">{m.trade_closed_notice()}</span>
		{:else if !affordable}
			<span role="alert" class="text-red-500">{m.trade_funds()}</span>
		{:else if !valid && (give.Copies.length || receive.Copies.length)}
			<span class="grey-text">{m.trade_invalid()}</span>
		{/if}
		<div class="flex justify-end gap-3">
			{#if review}
				<button type="button" class="btn btn-cancel btn-secondary" disabled={pending} onclick={() => review = false}>{m.trade_cancel()}</button>
			{/if}
			<button type="submit" class="btn btn-primary" disabled={pending || !valid || !affordable || missing}>
				{review ? data.previous ? m.trade_send_counter() : m.trade_send() : m.trade_review()}
			</button>
		</div>
	</form>
{/if}
