<script lang="ts">
	
	import { untrack } from "svelte"
import BackLink from "#components/BackLink.svelte"
	import Head from "#components/Head.svelte"
	import Tab from "#components/Tab.svelte"
	import TabData from "#components/TabData.ts"
	import TabNav from "#components/TabNav.svelte"
	import { m } from "#lib/paraglide/messages.js"
	import { tabLabel } from "#lib/tabLabel.ts"
	import ServerList from "../ServerList.svelte"
	import type { PageData } from "./$types"
	import DataForm from "./Data.svelte"
	import NetworkForm from "./Network.svelte"
	import PrivacyForm from "./Privacy.svelte"
	import SavedData from "./SavedData.svelte"
	import ViewForm from "./View.svelte"
	import "#components/forms/settings.css"

	const { data }: { data: PageData } = $props()
	let tabData = $state(untrack(() => TabData(data.url, ["Details", "Servers", "Privacy", "Place file"])))
</script>

<Head name={data.siteName} title={m.place_settings_title({ name: data.name })} />

<div class="game-settings settings-page light-text">
	<BackLink href="/place/{data.id}/{data.slug}" label={m.place_back()} />
	<header>
		<h1>{m.place_settings()}</h1>
		<span>{data.name}</span>
	</header>
	<TabNav bind:tabData compact labelForTab={tabLabel} />
	{#key data.id}
		<Tab bind:tabData keepMounted><ViewForm {data} /></Tab>
		<Tab bind:tabData keepMounted>
			<NetworkForm {data} />
			{#if data.isOwner}
				<SavedData {data} />
			{/if}
			{#if tabData.currentTab === "Servers"}
				<ServerList place={data} manage />
			{/if}
		</Tab>
		<Tab bind:tabData keepMounted><PrivacyForm {data} /></Tab>
		<Tab bind:tabData keepMounted><DataForm {data} /></Tab>
	{/key}
</div>
