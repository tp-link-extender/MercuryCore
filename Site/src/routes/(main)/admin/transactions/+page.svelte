<script lang="ts">
	import { untrack } from "svelte"
	import AdminHeading from "#components/AdminHeading.svelte"
	import SidebarShell from "#components/SidebarShell.svelte"
	import TabData from "#components/TabData.ts"
	import TransactionTable from "#components/TransactionTable.svelte"
	import { m } from "#lib/paraglide/messages.js"

	const { data } = $props()

	let tabData = $state(
		untrack(() =>
			TabData(data.url, ["All transactions"], ["fa-money-bill-wave"])
		)
	)
</script>

<AdminHeading siteName={data.siteName} title={m.admin_transactions()} />

<SidebarShell bind:tabData>
	<TransactionTable
		transactions={data.transactions}
		ownerData={data.ownerData}
		currencySymbol={data.currencySymbol} />
</SidebarShell>
