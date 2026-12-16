<script lang="ts">
	import { untrack } from "svelte"
	import AdminLink from "#components/AdminLink.svelte"
	import Head from "#components/Head.svelte"
	import SidebarShell from "#components/SidebarShell.svelte"
	import Tab from "#components/Tab.svelte"
	import TabData from "#components/TabData.ts"

	const { data } = $props()

	const assetTypes = Object.freeze([
		["Shirts", "🧥", "Shirt"],
		["T-Shirts", "👕", "T-Shirt"],
		["Pants", "👖", "Pants"],
		["Decals", "🖼️", "Decal"],
		["Faces", "😏", "Face"]
	])

	let tabData = $state(
		untrack(() => TabData(data.url, ["Create" /*, "Creations" */]))
	)
	// let tabData2 = $state(
	// 	TabData(data.url, ["Shirts", "T-Shirts", "Pants", "Decals"])
	// )
</script>

<Head name={data.siteName} title="Create" />

<h1 class="text-center pb-4">Create</h1>

<SidebarShell bind:tabData space>
	<Tab bind:tabData class="grid lg:grid-cols-4 gap-4">
		{#each assetTypes as asset, num}
			<AdminLink
				href="/develop/create?asset={asset[2]}"
				emoji={asset[1]}
				{num}
				total={assetTypes.length}
				name={asset[0]} />
		{/each}
	</Tab>

	<!-- <Tab bind:tabData>
		<TabNav bind:tabData={tabData2} justify />
		<form
			onsubmit={e => e.preventDefault()}
			action="/character?tab={tabData.currentTab}"
			class="pb-4">
			<input type="hidden" name="tab" value={tabData.currentTab} />
			<div class="input-group">
				<input
					type="text"
					name="q"
					placeholder="Search for an item"
					aria-label="Search for an item"
					aria-describedby="button-addon2" />
				<button
					class="btn btn-secondary"
					aria-label="Search"
					id="button-addon2">
					<fa fa-search></fa>
				</button>
			</div>
		</form>
	</Tab> -->
</SidebarShell>
