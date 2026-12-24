<script lang="ts">
	import { onMount } from "svelte"
	import CurrencyAmount from "#components/CurrencyAmount.svelte"
	import {
		BalanceRefresh,
		balanceDependency,
		balanceRetryMs,
		formatBalance,
		stipendParts
	} from "#lib/balance.ts"
	import { m } from "#lib/paraglide/messages.js"
	import { invalidate } from "$app/navigation"

	interface Props {
		amount: bigint | undefined
		nextStipendAt: number | undefined
		symbol: string
	}

	const { symbol, amount, nextStipendAt }: Props = $props()
	const refresh = new BalanceRefresh(() => invalidate(balanceDependency, true))
	const label = $derived(m.nav_economy_balance({
		amount: amount === undefined ? m.economy_balance_unavailable() : formatBalance(amount), 
		symbol
	}))
	let visible = $state(false)
	let now = $state<number>()
	const parts = $derived(
		now !== undefined && nextStipendAt !== undefined ? stipendParts(nextStipendAt, now) : undefined
	)

	function syncVisibility(): void {
		visible = !document.hidden
	}

	onMount(syncVisibility)

	$effect(() => {
		if (!visible) return
		const balance = amount
		const due = nextStipendAt
		if (balance !== undefined && due === undefined) return

		function tick(): void {
			const time = Date.now()
			now = time
			if (due !== undefined && time < due) return
			refresh.check(time, balance, due).catch(error =>
				console.error("Failed to refresh balance", error)
			)
		}

		if (due !== undefined) tick()
		const timer = setInterval(tick, due === undefined ? balanceRetryMs : 1000)
		return () => clearInterval(timer)
	})
</script>

<svelte:document onvisibilitychange={syncVisibility} />

<a
	href="/economy"
	aria-label={label}
	aria-describedby="next-stipend-countdown"
	class="tooltip light-text no-underline whitespace-nowrap">
	<CurrencyAmount {symbol} {amount} compact />
	<span
		class="tooltip-content stipend-tooltip"
		id="next-stipend-countdown"
		role="tooltip"
		aria-label={parts ? m.nav_stipend_duration(parts) : undefined}>
		{#if nextStipendAt === undefined}
			{m.nav_stipend_unavailable()}
		{:else}
			<span>{m.nav_next_stipend()}</span>
			<span>{parts ? Object.values(parts).join(":") : "—"}</span>
		{/if}
	</span>
</a>

<style>
	.tooltip > .stipend-tooltip {
		flex-direction: column;
		gap: 0;
		white-space: normal;
	}

	.stipend-tooltip > span {
		color: inherit;
	}

	/* On phones the balance sits by the screen edge, and a centred tooltip would widen the page even while hidden */
	@media (max-width: 767px) {
		.tooltip > .stipend-tooltip {
			left: auto;
			right: 0;
			transform: none;
		}
	}
</style>
