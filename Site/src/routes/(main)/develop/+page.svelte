<script lang="ts">
	import { untrack } from "svelte"
	import AdminLink from "#components/AdminLink.svelte"
	import Head from "#components/Head.svelte"
	import SidebarShell from "#components/SidebarShell.svelte"
	import Tab from "#components/Tab.svelte"
	import TabData from "#components/TabData.ts"
	import { m } from "#lib/paraglide/messages.js"
	import { tabLabel } from "#lib/tabLabel.ts"
	import { canCreateAssetType } from "./create/assetTypes"
	import MyLibrary from "./MyLibrary.svelte"

	const { data } = $props()

	const assetTypes = $derived(([
		[m.catalog_shirts(), "fa-shirt-long-sleeve", "Shirt"],
		[m.catalog_tshirts(), "fa-shirt", "T-Shirt"],
		[m.catalog_pants(), "fa-pants", "Pants"],
		[m.catalog_faces(), "fa-face-smile", "Face"],
		[m.library_decals(), "fa-image", "Decal"],
		[m.library_models(), "fa-cube", "Model"],
		[m.library_meshes(), "fa-vector-square", "Mesh"],
		[m.library_audio(), "fa-music", "Audio"],
		[m.library_scripts(), "fa-file-code", "Script"],
	] as const).filter(asset => canCreateAssetType(asset[2], data.user.permissionLevel)))

	let tabData = $state(
		untrack(() => TabData(data.url, ["Create", "My library"]))
	)
</script>

<Head name={data.siteName} title={m.nav_create()} />

<h1 class="ctnr pb-8">{m.nav_create()}</h1>

<SidebarShell bind:tabData labelForTab={tabLabel} syncUrl>
	<Tab bind:tabData class="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 min-w-0">
		<AdminLink
			href="/games/create"
			iconClass="fa-mountain-sun"
			num={0}
			total={assetTypes.length + 1}
			name={m.search_cat_places()} />
		{#each assetTypes as asset, num}
			<AdminLink
				href="/develop/create?asset={asset[2]}"
				iconClass={asset[1]}
				num={num + 1}
				total={assetTypes.length + 1}
				name={asset[0]} />
		{/each}
	</Tab>
	<Tab bind:tabData class="min-w-0">
		<MyLibrary permissionLevel={data.user.permissionLevel} symbol={data.currencySymbol} />
	</Tab>
</SidebarShell>
