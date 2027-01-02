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
	<table class="transactions w-full" style="--stripe: var(--{stripe})">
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

	/* On phones each transaction is stacked: who it was between, then what moved and when */
	@media (max-width: 639px) {
		.transactions, tbody, tbody tr { display: block; }
		thead { display: none; }
		tbody tr {
			display: grid;
			grid-template-columns: auto auto minmax(0, 1fr);
			grid-template-areas: "from arrow to" "sent received time";
			align-items: center;
			column-gap: 0.75rem;
			padding: 0.25rem 0.5rem;
		}
		tbody tr :global(td) { height: auto; padding: 0.25rem 0; }
		tbody tr :global(td:nth-child(1)) { grid-area: from; }
		tbody tr :global(td:nth-child(2)) { grid-area: sent; }
		tbody tr :global(td:nth-child(3)) { grid-area: time; justify-self: end; }
		tbody tr :global(td:nth-child(4)) { grid-area: received; }
		tbody tr :global(td:nth-child(5)) { grid-area: to; }
		/* a side which sends nothing back needs no placeholder */
		tbody tr :global(td.empty) { display: none; }
		tbody tr::after { content: "→"; grid-area: arrow; color: var(--grey-text); }
		tbody td[colspan] { grid-column: 1 / -1; }
	}
</style>
