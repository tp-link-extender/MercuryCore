<script lang="ts">
	import { untrack } from "svelte"
	import "./settings.css"
	import Head from "#components/Head.svelte"
	import Tab from "#components/Tab.svelte"
	import TabData from "#components/TabData.ts"
	import TabNav from "#components/TabNav.svelte"
	import DataForm from "./Data.svelte"
	import NetworkForm from "./Network.svelte"
	import PrivacyForm from "./Privacy.svelte"
	import PrivatelinkForm from "./Privatelink.svelte"
	import TicketForm from "./Ticket.svelte"
	import ViewForm from "./View.svelte"

	const { data } = $props()

	let tabData = $state(
		untrack(() =>
			TabData(
				data.url,
				["View", "Network", "Privacy", "Data"],
				["fa-eye", "fa-network-wired", "fa-eye-low-vision", "fa-database"]
			)
		)
	)
</script>

<Head name={data.siteName} title="{data.name} Settings" />

<!--
	Pretty chuffed with this way of organising forms, makes it way easier to have multiple forms on a page without them messing each other up.
 -->
<div class="ctnr max-w-220 light-text">
	<div class="pb-4">
		<h1>Configure {data.name}</h1>
		<a href="/place/{data.id}/{data.slug}" class="no-underline">
			<fa fa-caret-left></fa>
			Back to place
		</a>
	</div>

	<TabNav bind:tabData />
	<Tab bind:tabData>
		<h2 class="text-xl">Server view</h2>
		<p class="grey-text pb-6">
			Change the title and description of your server.
		</p>
		<ViewForm {data} />
	</Tab>

	<Tab bind:tabData>
		<h2 class="text-xl">Network</h2>
		<p class="grey-text pb-6">
			Change the network configurations of your server.
		</p>
		<TicketForm {data} />
		{#key data.serverTicket}
			<NetworkForm {data} />
		{/key}
	</Tab>

	<Tab bind:tabData>
		<h2 class="text-xl">Privacy</h2>
		<p class="grey-text pb-6">
			Enable private server to make your game only accessible to those
			with the link.
		</p>
		<PrivatelinkForm {data} />
		{#key data.privateTicket}
			<PrivacyForm {data} />
		{/key}
	</Tab>

	<Tab bind:tabData>
		<h2 class="text-xl">Data</h2>
		<p class="grey-text pb-6">
			Configure place data saved to {data.siteName}.
		</p>
		<DataForm {data} />
	</Tab>
</div>
