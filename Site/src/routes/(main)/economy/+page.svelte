<script lang="ts">
	import { TransferWithID } from "economy/economy"
	import { Buf, BufReader } from "economy/items"
	import CurrencyAmount from "#components/CurrencyAmount.svelte"
	import Head from "#components/Head.svelte"
	import Transaction from "#components/Transaction.svelte"
	import fade from "#lib/fade.ts"
	import { m } from "#lib/paraglide/messages.js"
	import type { PageProps } from "./$types"

	const { data }: PageProps = $props()
	const transactions = $derived(data.transactions ?? [])
</script>

<Head name={data.siteName} title="Economy" />

<h1 class="text-center">Economy</h1>

<div class="ctnr pt-12 flex flex-col gap-4">
	<!-- Top section -->
	<div class="grid lg:grid-cols-[1fr_1fr] gap-4">
		<!-- Current balance card -->
		<div class="card bg-darker p-4">
			<h2>Current balance</h2>
			<CurrencyAmount symbol={data.currencySymbol} amount={data.userBalance} />
		</div>
	</div>

	<h2>Your recent transactions</h2>

	<div class="card bg-darker p-4">
		<table class="w-full">
			<thead>
				<tr>
					<th>From</th>
					<th>Sent</th>
					<th>Time</th>
					<th>Received</th>
					<th>To</th>
				</tr>
			</thead>
			<tbody>
				{#each transactions as transaction, num}
					{@const transfer = TransferWithID.Deserialise(
						new BufReader(new Buf(transaction))
					)}
					<tr
						in:fade={{
							num,
							total: transactions.length,
							max: 12
						}}>
						<Transaction
							{transfer}
							ownerData={data.ownerData}
							currencySymbol={data.currencySymbol} />
					</tr>
				{:else}
					{#if data.transactions === undefined}
						<tr><td colspan="5">{m.economy_history_unavailable()}</td></tr>
					{/if}
				{/each}
			</tbody>
		</table>
	</div>
</div>

<style>
	tbody tr:nth-child(2n-1) {
		background: var(--background);
	}

	h2 {
		@apply text-xl font-500;
	}
</style>
