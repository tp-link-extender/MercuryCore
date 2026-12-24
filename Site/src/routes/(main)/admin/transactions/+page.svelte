<script lang="ts">
	import { TransferWithID } from "economy/economy"
	import { Buf, BufReader } from "economy/items"
	import { untrack } from "svelte"
	import AdminHeading from "#components/AdminHeading.svelte"
	import SidebarShell from "#components/SidebarShell.svelte"
	import TabData from "#components/TabData.ts"
	import Transaction from "#components/Transaction.svelte"
	import fade from "#lib/fade.ts"

	const { data } = $props()

	let tabData = $state(
		untrack(() =>
			TabData(data.url, ["All transactions"], ["fa-money-bill-wave"])
		)
	)
</script>

<AdminHeading siteName={data.siteName} title="Transactions" class="" />

<SidebarShell bind:tabData class="max-w-300">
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
			{#each data.transactions as transaction, num}
				{@const transfer = TransferWithID.Deserialise(
					new BufReader(new Buf(transaction))
				)}
				<tr
					in:fade={{
						num,
						total: data.transactions.length,
						max: 12
					}}>
					<Transaction
						{transfer}
						ownerData={data.ownerData}
						currencySymbol={data.currencySymbol} />
				</tr>
			{/each}
		</tbody>
	</table>
</SidebarShell>

<style>
	/* Change colour of every second row */
	tbody tr:nth-child(2n-1) {
		background: var(--darker);
	}
</style>
