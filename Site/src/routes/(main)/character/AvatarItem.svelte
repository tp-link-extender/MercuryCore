<script lang="ts">
	import WearingMark from "./WearingMark.svelte"
	import LimitedBadge from "#components/LimitedBadge.svelte"
	import { m } from "#lib/paraglide/messages.js"
	import { encode } from "#lib/urlName.ts"
	import type { Asset } from "./wardrobe.ts"

	const {
		asset,
		worn = false,
		busy,
		select,
	}: {
		asset: Asset
		worn?: boolean
		busy: boolean
		select: (asset: Asset) => void
	} = $props()
</script>

<button
	type="button"
	class={{ worn }}
	disabled={busy}
	aria-label={asset.wearing
		? m.character_remove({ name: asset.name })
		: m.character_wear({ name: asset.name })}
	aria-pressed={worn ? undefined : asset.wearing}
	onclick={() => select(asset)}
>
	<span class="tile">
		<img
			src="/catalog/{asset.id}/{encode(asset.name)}/icon?v={asset.iconVersion}"
			loading="lazy"
			alt=""
		/>
		{#if worn}
			<span class="remove"><fa fa-xmark></fa></span>
		{:else}
			{#if asset.limited}<LimitedBadge wardrobe />{/if}
			{#if asset.wearing}<WearingMark />{/if}
		{/if}
	</span>
	{#if !worn}<span class="truncate">{asset.name}</span>{/if}
</button>

<style>
	button {
		display: grid;
		gap: 7px;
		min-width: 0;
		color: inherit;
		font-size: 14px;
		font-weight: 650;
		line-height: 1.3;
		text-align: start;
		background: none;
		border: none;
		padding: 0;
		grid-template-columns: minmax(0, 1fr);
	}
	.tile {
		position: relative;
		display: grid;
		place-items: center;
		aspect-ratio: 1;
		width: 100%;
		border-radius: 11px;
		overflow: hidden;
		background: #1e1d21;
		transition: box-shadow 0.16s;
	}
	img {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		object-fit: contain;
	}
	button:enabled:hover .tile {
		box-shadow: 0 0 0 2px #756488;
	}
	button[aria-pressed="true"] .tile::after {
		content: "";
		position: absolute;
		inset: 0;
		border-radius: inherit;
		border: 2px solid #9966ff;
	}
	.remove {
		position: absolute;
		display: grid;
		place-items: center;
		border-radius: 50%;
		color: #bbb8c6;
		background: #111015d9;
		width: 20px;
		height: 20px;
		top: 4px;
		right: 4px;
		font-size: 10px;
	}
	.worn:enabled:hover .tile {
		box-shadow: 0 0 0 2px #c6adff;
	}
	@media (max-width: 767px) {
		button {
			font-size: 13px;
		}
	}
	@media (prefers-reduced-motion: no-preference) {
		.worn {
			animation: equip 180ms ease-out;
		}
		@keyframes equip {
			from {
				opacity: 0;
				transform: translateY(4px);
			}
		}
		[aria-pressed="true"] .tile {
			animation: pulse 390ms ease-in-out;
		}
	}
	@keyframes pulse {
		from {
			box-shadow: 0 0 0 1px #ad87ff;
		}
		to {
			box-shadow: 0 0 0 5px transparent;
		}
	}
</style>
