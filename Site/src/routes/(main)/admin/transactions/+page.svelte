<script lang="ts">
	import { untrack } from "svelte"
	import AdminHeading from "#components/AdminHeading.svelte"
	import SidebarShell from "#components/SidebarShell.svelte"
	import TabData from "#components/TabData.ts"
	import TransactionTable from "#components/TransactionTable.svelte"

	const { data } = $props()

	let tabData = $state(
		untrack(() =>
			TabData(data.url, ["All transactions"], ["fa-money-bill-wave"])
		)
	)
</script>

<AdminHeading siteName={data.siteName} title="Transactions" class="" />

<SidebarShell bind:tabData class="max-w-300">
	<TransactionTable
		transactions={data.transactions}
		ownerData={data.ownerData}
		currencySymbol={data.currencySymbol} />
</SidebarShell>
