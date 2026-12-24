<script lang="ts">
	import { untrack } from "svelte"
	import "./settings.css"
	import Head from "#components/Head.svelte"
	import Tab from "#components/Tab.svelte"
	import TabData from "#components/TabData.ts"
	import TabNav from "#components/TabNav.svelte"
	import { m } from "#lib/paraglide/messages.js"
	import { tabLabel } from "#lib/tabLabel.ts"
	import DataForm from "./Data.svelte"
	import NetworkForm from "./Network.svelte"
	import PrivacyForm from "./Privacy.svelte"
	import PrivatelinkForm from "./Privatelink.svelte"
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

<Head name={data.siteName} title={m.place_settings_title({ name: data.name })} />

<!--
	Pretty chuffed with this way of organising forms, makes it way easier to have multiple forms on a page without them messing each other up.
 -->
<div class="ctnr light-text">
	<div class="pb-4">
		<h1>{m.place_configure({ name: data.name })}</h1>
		<a href="/place/{data.id}/{data.slug}" class="no-underline">
			<fa fa-caret-left></fa>
			{m.place_back()}
		</a>
	</div>

	<TabNav bind:tabData labelForTab={tabLabel} />
	<Tab bind:tabData>
		<h2 class="text-xl">{m.place_server_view()}</h2>
		<p class="grey-text pb-6">
			{m.place_server_view_help()}
		</p>
		<ViewForm {data} />
	</Tab>

	<Tab bind:tabData>
		<h2 class="text-xl">{m.place_network()}</h2>
		<p class="grey-text pb-6">
			{m.place_network_help()}
		</p>
		<NetworkForm {data} />
	</Tab>

	<Tab bind:tabData>
		<h2 class="text-xl">{m.place_privacy()}</h2>
		<p class="grey-text pb-6">
			{m.place_privacy_help()}
		</p>
		<PrivatelinkForm {data} />
		{#key data.privateTicket}
			<PrivacyForm {data} />
		{/key}
	</Tab>

	<Tab bind:tabData>
		<h2 class="text-xl">{m.place_data()}</h2>
		<p class="grey-text pb-6">
			{m.place_data_help({ siteName: data.siteName })}
		</p>
		<DataForm {data} />
	</Tab>
</div>
