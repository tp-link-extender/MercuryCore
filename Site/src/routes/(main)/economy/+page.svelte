<script lang="ts">
	import CurrencyAmount from "#components/CurrencyAmount.svelte"
	import Head from "#components/Head.svelte"
	import TransactionTable from "#components/TransactionTable.svelte"
	import { m } from "#lib/paraglide/messages.js"
	import type { PageProps } from "./$types"

	const { data }: PageProps = $props()
</script>

<Head name={data.siteName} title={m.nav_economy()} />

<h1 class="ctnr">{m.nav_economy()}</h1>

<div class="ctnr pt-12 flex flex-col gap-4">
	<!-- Top section -->
	<div class="grid lg:grid-cols-[1fr_1fr] gap-4">
		<!-- Current balance card -->
		<div class="card bg-darker p-4">
			<h2>{m.asset_current_balance()}</h2>
			<CurrencyAmount symbol={data.currencySymbol} amount={data.userBalance} />
		</div>
	</div>

	<h2>{m.asset_recent_transactions()}</h2>

	<div class="card bg-darker p-4">
		<TransactionTable
			transactions={data.transactions}
			ownerData={data.ownerData}
			currencySymbol={data.currencySymbol}
			stripe="background" />
	</div>
</div>

<style lang="postcss">
	h2 {
		@apply text-xl font-500;
	}
</style>
