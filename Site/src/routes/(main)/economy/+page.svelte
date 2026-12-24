<script lang="ts">
	import CurrencyAmount from "#components/CurrencyAmount.svelte"
	import Head from "#components/Head.svelte"
	import TransactionTable from "#components/TransactionTable.svelte"
	import type { PageProps } from "./$types"

	const { data }: PageProps = $props()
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
		<TransactionTable
			transactions={data.transactions}
			ownerData={data.ownerData}
			currencySymbol={data.currencySymbol}
			stripe="background" />
	</div>
</div>

<style>
	h2 {
		@apply text-xl font-500;
	}
</style>
