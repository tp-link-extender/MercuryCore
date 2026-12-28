<script lang="ts">
	import { untrack } from "svelte"
	import AdminHeading from "#components/AdminHeading.svelte"
	import Pagination from "#components/Pagination.svelte"
	import SidebarShell from "#components/SidebarShell.svelte"
	import TabData from "#components/TabData.ts"
	import { m } from "#lib/paraglide/messages.js"
	import AssetApprove from "./AssetApprove.svelte"
	import BannerApprove from "./BannerApprove.svelte"
	import ThumbnailApprove from "./ThumbnailApprove.svelte"

	const { data } = $props()
	let reviewIssue = $state<string>()

	let tabData = $state(
		untrack(() => TabData(data.url, ["Asset queue"], ["fa-file-circle-xmark"]))
	)
</script>

<AdminHeading siteName={data.siteName} title={m.admin_asset_approval()} />

<SidebarShell
	bind:tabData
	class="grid gap-4 grid-cols-2 xl:grid-cols-6 lg:grid-cols-5 md:grid-cols-3 sm:grid-cols-4">
	{#if reviewIssue}
		<p role="alert" class="col-span-full text-red-500">{reviewIssue}</p>
	{/if}
	{#each data.banners as banner (banner.version)}
		<BannerApprove {banner} onissue={message => reviewIssue = message} />
	{/each}
	{#each data.thumbnails as thumbnail (thumbnail.version)}
		<ThumbnailApprove {thumbnail} onissue={message => reviewIssue = message} />
	{/each}
	{#each data.assets as asset, num (`${asset.id}:${asset.reviewToken ?? ""}`)}
		<AssetApprove {asset} {num} total={data.assets.length} onissue={message => reviewIssue = message} />
	{/each}
	{#if !data.banners.length && !data.assets.length && !data.thumbnails.length}
		<h2 class="col-span-full text-center">{m.admin_no_assets_to_review()}</h2>
	{/if}
	{#if data.pages > 1}
		<div class="col-span-full">
			<Pagination totalPages={data.pages} />
		</div>
	{/if}
</SidebarShell>
