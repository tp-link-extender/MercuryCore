<script lang="ts">
	import type { Snippet } from "svelte"
	import LimitedBadge from "#components/LimitedBadge.svelte"
	import { encode } from "#lib/urlName.ts"

	const {
		asset,
		children,
		compact = false,
		selected = false,
		serial,
	}: {
		asset: { id: number; name: string; iconVersion: string; limited?: boolean }
		children?: Snippet
		compact?: boolean
		selected?: boolean
		serial?: number
	} = $props()
</script>

<span class={["item", { compact, selected }]}>
	<span class="tile">
		<img
			src="/catalog/{asset.id}/{encode(asset.name)}/icon?v={asset.iconVersion}"
			loading="lazy"
			alt=""
		/>
		{#if !compact && asset.limited}<LimitedBadge wardrobe {serial} />{/if}
		{@render children?.()}
	</span>
	{#if !compact}<span class="truncate">{asset.name}</span>{/if}
</span>

<style>
	.item {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: 7px;
		min-width: 0;
		font-size: var(--item-name-size, 14px);
		font-weight: 650;
		line-height: 1.3;
		text-align: start;
	}
	.tile {
		position: relative;
		display: grid;
		place-items: center;
		aspect-ratio: 1;
		width: 100%;
		border-radius: var(--rounding-lg);
		overflow: hidden;
		background: #1e1d21;
		transition: box-shadow 0.16s;
	}
	img {
		position: absolute;
		width: 84%;
		height: 84%;
		object-fit: contain;
	}
	:global(:is(a, button:enabled):hover) > .item .tile {
		box-shadow: 0 0 0 2px #756488;
	}
	:global(button:enabled:hover) > .compact .tile {
		box-shadow: 0 0 0 2px #c6adff;
	}
	.selected .tile::after {
		content: "";
		position: absolute;
		inset: 0;
		border-radius: inherit;
		border: 2px solid #9966ff;
	}
	@media (max-width: 767px) {
		.item {
			font-size: var(--item-name-mobile-size, 13px);
		}
	}
	@media (prefers-reduced-motion: no-preference) {
		.selected .tile {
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
