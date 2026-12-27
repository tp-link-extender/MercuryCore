<script lang="ts">
	import { formatBalance } from "#lib/balance.ts"

	interface Props {
		amount: bigint | number | undefined
		compact?: boolean
		symbol: string
	}

	const { symbol, amount, compact = false }: Props = $props()
	const formatted = $derived(formatBalance(amount, compact))
</script>

{#if compact}
	<span class="inline-flex items-center gap-1">
		<span class="text-emerald-600">{symbol}</span>
		<span class="tabular-nums slashed-zero text-emerald-600">{formatted}</span>
	</span>
{:else}
	<div class="flex flex-row items-center text-2rem">
		<span class="pr-2 text-emerald-600">{symbol}</span>
		<data class="tabular-nums slashed-zero flex flex-row text-emerald-600" value={amount?.toString()}>
			{formatted}
		</data>
	</div>
{/if}
