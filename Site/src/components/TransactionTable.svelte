<script lang="ts">
	import { TransferWithID } from "economy/economy"
	import { Buf, BufReader } from "economy/items"
	import Transaction from "#components/Transaction.svelte"
	import type { OwnerData } from "#lib/economy.ts"
	import fade from "#lib/fade.ts"
	import { m } from "#lib/paraglide/messages.js"

	const {
		transactions,
		ownerData,
		currencySymbol,
		stripe = "darker",
	}: {
		/** Serialised transfers, or undefined when the Economy could not be reached. */
		transactions: Uint8Array<ArrayBuffer>[] | undefined
		ownerData: OwnerData
		currencySymbol: string
		stripe?: "background" | "darker"
	} = $props()
</script>

<div class="overflow-x-auto">
	<table class="w-full" style="--stripe: var(--{stripe})">
		<thead>
			<tr>
				<th>{m.component_transaction_from()}</th>
				<th>{m.component_transaction_sent()}</th>
				<th>{m.component_transaction_time()}</th>
				<th>{m.component_transaction_received()}</th>
				<th>{m.component_transaction_to()}</th>
			</tr>
		</thead>
		<tbody>
			{#each transactions ?? [] as transaction, num}
				{const transfer = $derived(TransferWithID.Deserialise(
					new BufReader(new Buf(transaction))
				))}
				<tr
					in:fade={{
						num,
						total: transactions?.length,
						max: 12
					}}>
					<Transaction {transfer} {ownerData} {currencySymbol} />
				</tr>
			{:else}
				{#if transactions === undefined}
					<tr><td colspan="5">{m.economy_history_unavailable()}</td></tr>
				{/if}
			{/each}
		</tbody>
	</table>
</div>

<style>
	/* Change colour of every second row */
	tbody tr:nth-child(2n-1) {
		background: var(--stripe);
	}
</style>
