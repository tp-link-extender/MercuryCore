<script lang="ts">
	import { headshotUrl } from "#lib/headshots.ts"
	import type { Trade, TradeRequest } from "economy/api"
	import { untrack } from "svelte"
	import Head from "#components/Head.svelte"
	import NotificationBadge from "#components/NotificationBadge.svelte"
	import Pagination from "#components/Pagination.svelte"
	import SearchInput from "#components/SearchInput.svelte"
	import { linkedTabData } from "#components/TabData.ts"
	import TabNav from "#components/TabNav.svelte"
	import UsernamePicker from "#components/UsernamePicker.svelte"
	import { formatDateTime } from "#lib/i18n.ts"
	import { m } from "#lib/paraglide/messages.js"
	import { resultRange } from "#lib/resultRange.ts"
	import { tradePartnerId, tradeTabs } from "#lib/trades.ts"
	import { useSearchNavigation } from "#lib/ui/useSearchNavigation.ts"
	import { afterNavigate, goto, invalidateAll } from "$app/navigation"
	import type { PageData } from "./$types"
	import Editor from "./Editor.svelte"
	import Side from "./Side.svelte"
	import { tradeAction } from "./trade.remote"

	const { data }: { data: PageData } = $props()
	let tabData = $derived(linkedTabData(data.url, tradeTabs, data.tab))
	const labels: { [_: string]: () => string } = Object.freeze({
		closed: m.trade_closed,
		completed: m.trade_completed,
		declined: m.trade_declined,
		expired: m.trade_expired,
		pending: m.trade_pending,
		received: m.trade_received,
		sent: m.trade_sent,
	})
	const href = (tab: string): string => tab === "received" ? "/trades" : `/trades?tab=${tab}`
	let searchValue = $state(untrack(() => data.search))
	const search = useSearchNavigation(() => {
		searchValue = data.search
	})

	function submitSearch(event?: SubmitEvent): void {
		event?.preventDefault()
		search.submit(searchValue, href(data.tab))
	}

	let confirming = $state("")
	let pending = $state(false)
	let message = $state("")
	let failed = $state(false)

	afterNavigate(({ to }) => {
		message = ""
		confirming = ""
		const hash = to?.url.hash
		if (!hash?.startsWith("#trade-")) return
		const card = document.querySelector(`#${CSS.escape(hash.slice(1))}`)
		if (card instanceof HTMLDetailsElement) {
			card.open = true
			card.scrollIntoView({ block: "nearest" })
		}
	})

	async function submit(change: TradeRequest): Promise<void> {
		if (pending) return
		pending = true
		message = ""
		confirming = ""
		try {
			const result = await tradeAction(change)
			failed = result !== "done"
			if (result !== "done") {
				message = result === "funds" ? m.trade_funds() : result === "unavailable" ? m.trade_unavailable()
					: result === "unknown" ? m.trade_unknown() : m.trade_changed()
				await invalidateAll()
				return
			}
			const accepted = change.Action === "accept"
			const declined = change.Action === "decline"
			await goto(href(accepted ? "completed" : declined ? "closed" : "sent"), { invalidateAll: true })
			message = accepted ? m.trade_done_accept() : declined ? m.trade_done_decline() : m.trade_done()
		} catch {
			failed = true
			message = m.trade_unknown()
		} finally {
			pending = false
		}
	}

	$effect(() => {
		const active = data.previous ? [data.previous] : data.rows.filter(t => t.Status === "pending")
		if (active.length === 0) return
		const expiry = Math.min(...active.map(t => t.Expires))
		const timer = setTimeout(() => invalidateAll(), Math.max(expiry - data.checkedAt, 100))
		return () => clearTimeout(timer)
	})
</script>

<Head name={data.siteName} title={m.trade_title()} />

<div class="ctnr light-text flex flex-col gap-4">
	<div class="flex flex-wrap items-center justify-between gap-3">
		<h1>{m.trade_title()}</h1>
		<form action="/trades" class="flex w-full items-center gap-2 sm:w-auto">
			{#key data.username}
				<UsernamePicker name="with" label={m.trade_user()} help={m.trade_choose()} username={data.username} options={data.friends} compact />
			{/key}
			<button type="submit" class="btn btn-primary">{m.trade_start()}</button>
		</form>
	</div>
	{#if data.problem}<span role="alert" class="text-red-500">{data.problem}</span>{/if}
	{#if message}
		<span role="status" class={failed ? "text-red-500" : "text-emerald-600"}>{message}</span>
	{/if}
	{#if data.partner}
		{#key data.previous?.ID ?? data.partner.id}
			<Editor {data} {pending} {submit} />
		{/key}
	{:else}
		<nav aria-label={m.trade_title()} data-sveltekit-reset="false">
			<TabNav bind:tabData hrefForTab={href} labelForTab={tab => labels[tab]()} compact class="<sm:[&>li]:min-w-1/2">
				{#snippet tabSuffix(tab)}
					{#if tab === "received"}<NotificationBadge count={data.received} />{/if}
				{/snippet}
			</TabNav>
		</nav>
		<div class="flex flex-wrap items-center justify-end gap-3">
			<form action="/trades" onsubmit={submitSearch} role="search" aria-label={labels[data.tab]()} class="flex-1 <sm:basis-full">
				{#if data.tab !== "received"}<input type="hidden" name="tab" value={data.tab} />{/if}
				<div class="w-full max-w-96">
					<SearchInput name="q" bind:value={searchValue} oninput={() => search.schedule(submitSearch)} label={m.trade_search_username()} />
				</div>
			</form>
			<div class="grey-text text-right text-sm tabular-nums" aria-live="polite">
				{resultRange(data.offset, data.rows.length, data.resultCount)}
			</div>
		</div>
		{#each data.rows as trade (trade.ID)}
			{@render offer(trade)}
		{:else}
			<h2 class="pt-12 text-center">
				{data.search ? m.account_no_results({ query: data.search }) : m.trade_empty()}
			</h2>
		{/each}
		{#if data.pages > 1}
			<Pagination totalPages={data.pages} />
		{/if}
	{/if}
</div>

{#snippet offer(trade: Trade)}
	{const sent = $derived(trade.Sender === data.user.id)}
	{const partner = $derived(data.profiles.get(tradePartnerId(trade, data.user.id)))}
	{const give = $derived(sent ? trade.Give : trade.Receive)}
	{const receive = $derived(sent ? trade.Receive : trade.Give)}
	{const missing = $derived(!partner || [...give.Copies, ...receive.Copies].some(c => !data.assets.has(c.Asset)))}
	{const username = $derived(partner ?? m.asset_unknown_owner())}
	<details id="trade-{trade.ID}" class={["card", { "bg-darker": trade.Status !== "pending" }]}
		ontoggle={event => {
			if (!event.currentTarget.open && confirming === trade.ID) confirming = ""
		}}>
		<summary class="flex items-center gap-3 px-4 py-3">
			{#if partner}
				<img alt="" class="rounded-full bg-background size-11 shrink-0" src={headshotUrl(partner)} loading="lazy" />
			{/if}
			<span class="flex min-w-0 flex-1 flex-col gap-1 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
				<span class="min-w-0 break-words text-lg">
					{sent ? m.trade_sent_to({ username }) : m.trade_sent_by({ username })}
				</span>
				<span class="grey-text text-sm">
					{labels[trade.Status]()} · {trade.Status === "pending"
						? m.trade_expires({ time: formatDateTime(trade.Expires, undefined, "UTC") })
						: formatDateTime(trade.Created, undefined, "UTC")}
				</span>
			</span>
			<fa fa-chevron-down aria-hidden="true" class="chevron grey-text shrink-0"></fa>
		</summary>
		<div class="flex flex-col gap-4 p-4">
			<div class="grid gap-6 md:grid-cols-2">
				<Side side={give} heading={m.trade_give()} assets={data.assets} symbol={data.currencySymbol} />
				<Side side={receive} heading={m.trade_receive()} assets={data.assets} symbol={data.currencySymbol} />
			</div>
			{#if trade.Status === "pending" && !sent}
				{#if missing}<span>{m.trade_closed_notice()}</span>{/if}
				{#if confirming === trade.ID}
					<strong>{m.trade_final()}</strong>
					<div class="flex flex-wrap justify-end gap-2">
						<button class="btn btn-cancel btn-secondary" onclick={() => confirming = ""}>{m.trade_cancel()}</button>
						<button class="btn btn-success" disabled={pending || missing} onclick={() => submit({ Action: "accept", ID: trade.ID })}>
							{m.trade_confirm_accept()}
						</button>
					</div>
				{:else}
					<div class="flex flex-wrap justify-end gap-2">
						<button class="btn btn-secondary" disabled={pending} onclick={() => submit({ Action: "decline", ID: trade.ID })}>{m.trade_decline()}</button>
						{#if !missing}
							<a class="btn btn-primary" href="/trades?counter={trade.ID}">{m.trade_counter()}</a>
							<button class="btn btn-success" disabled={pending} onclick={() => confirming = trade.ID}>{m.trade_accept()}</button>
						{/if}
					</div>
				{/if}
			{/if}
		</div>
	</details>
{/snippet}

<style>
	summary:hover .chevron {
		color: var(--light-text);
	}
	summary::-webkit-details-marker {
		display: none;
	}
	details[open] .chevron {
		transform: rotate(180deg);
	}
</style>
