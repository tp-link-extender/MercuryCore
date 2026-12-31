<script lang="ts">
	import { m } from "#lib/paraglide/messages.js"
	import { encode } from "#lib/urlName.ts"
	import AssetPurge from "./AssetPurge.svelte"
	import { rerenderForm } from "./actions.remote.js"

	const { asset, iconUrl, popoverId, token }: {
		asset: import("./$types").PageData["assets"][number]
		iconUrl: string
		popoverId: string
		token: string
	} = $props()

	const rerender = $derived(rerenderForm.for(asset.id))
	const mesh = $derived(asset.type === 4)
	const canPurge = $derived(Boolean(asset.imageAsset) || mesh)
	const purgeId = $derived(`purge${asset.id}`)
</script>

<div
	id={popoverId}
	class="light-text p-4 text-center w-100 max-w-90vw"
	popover="auto">
	<h2 class="text-base">{m.admin_asset_heading({ name: asset.name })}</h2>
	{#if mesh}
		<div class="text-center pb-3">
			<img
				class="checkerboard aspect-1 md:w-80 w-60"
				src={iconUrl}
				loading="lazy"
				alt={asset.name} />
		</div>
	{/if}
	{#if asset.imageAsset}
		<div class="text-center pb-3">
			<h3 class="text-xs pb-3">{m.admin_image_asset()}</h3>
			<img
				class="checkerboard aspect-1 md:w-80 w-60"
				src="/catalog/{asset.imageAsset.id}/{encode(asset.imageAsset.name)}/icon?review=1&token={token}"
				loading="lazy"
				alt={asset.imageAsset.name} />
		</div>
	{/if}
	{#if mesh || (asset.imageAsset && [11, 12].includes(asset.type))}
		<form {...rerender} class="w-full pb-3">
			<button class="btn btn-lg btn-primary w-full">
				<fa fa-arrows-rotate class="pr-1"></fa>
				{m.place_thumbnail_rerender_button()}
			</button>
		</form>
	{/if}
	{#if canPurge}
		<button
			popovertarget={purgeId}
			class="btn btn-lg btn-red-tertiary w-full">
			<fa fa-trash-xmark class="pr-1"></fa>
			{m.admin_purge()}
		</button>
	{/if}
</div>

{#if canPurge}
	<AssetPurge {asset} popoverId={purgeId} />
{/if}
