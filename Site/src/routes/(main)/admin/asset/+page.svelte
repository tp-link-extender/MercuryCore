<script lang="ts">
	import { untrack } from "svelte"
	import Head from "#components/Head.svelte"
	import Pagination from "#components/Pagination.svelte"
	import SidebarShell from "#components/SidebarShell.svelte"
	import TabData from "#components/TabData.ts"
	import AssetApprove from "./AssetApprove.svelte"
	import ThumbnailApprove from "./ThumbnailApprove.svelte"

	const { data } = $props()
	let reviewIssue = $state<string>()

	let tabData = $state(
		untrack(() => TabData(data.url, ["Asset queue"], ["fa-file-circle-xmark"]))
	)
</script>

<Head name={data.siteName} title="Asset approval - Admin" />

<div class="flex px-4 pb-6">
	<div class="<lg:hidden w-75"></div>
	<div class="flex w-full justify-center">
		<div class="w-full max-w-240 <md:px-4">
			<h1>Asset approval &ndash; Admin</h1>
			<a href="/admin" class="no-underline">
				<fa fa-caret-left></fa>
				Back to panel
			</a>
		</div>
		<div class="<lg:hidden shrink-9999 w-75"></div>
	</div>
</div>

<SidebarShell
	bind:tabData
	space
	class="grid gap-4 grid-cols-2 xl:grid-cols-6 lg:grid-cols-5 md:grid-cols-3 sm:grid-cols-4">
	{#if reviewIssue}
		<p role="alert" class="col-span-full text-red-500">{reviewIssue}</p>
	{/if}
	{#each data.thumbnails as thumbnail (thumbnail.version)}
		<ThumbnailApprove {thumbnail} onissue={message => reviewIssue = message} />
	{/each}
	{#each data.assets as asset, num (`${asset.id}:${asset.reviewToken ?? ""}`)}
		<AssetApprove {asset} {num} total={data.assets.length} onissue={message => reviewIssue = message} />
	{/each}
	{#if !data.assets.length && !data.thumbnails.length}
		<p class="col-span-full">No assets are waiting for review.</p>
	{/if}
	{#if data.pages > 1}
		<div class="col-span-full">
			<Pagination totalPages={data.pages} />
		</div>
	{/if}
</SidebarShell>
