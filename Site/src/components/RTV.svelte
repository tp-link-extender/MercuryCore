<script lang="ts">
	
	import CurrencyAmount from "#components/CurrencyAmount.svelte"
	import { m } from "#lib/paraglide/messages.js"
import { tooltip } from "#lib/ui/tooltip.ts"

	const { amount, symbol, profile = false }: {
		amount: number | bigint
		symbol: string
		profile?: boolean
	} = $props()
</script>

<div {@attach tooltip} class="tooltip light-text cursor-help hover:z-10" role="group" aria-label={m.rtv_name()}>
	{#if profile}
		{m.rtv()}
		<h2><CurrencyAmount {symbol} {amount} compact /></h2>
	{:else}
		<strong>{m.rtv()}</strong>
		<CurrencyAmount {symbol} {amount} compact />
	{/if}
	<span popover="manual" class="tooltip-content" aria-hidden="true">{m.rtv_name()}</span>
</div>
