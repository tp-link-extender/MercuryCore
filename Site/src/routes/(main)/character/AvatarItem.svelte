<script lang="ts">
	
	import ItemCard from "#components/ItemCard.svelte"
	import { m } from "#lib/paraglide/messages.js"
import WearingMark from "./WearingMark.svelte"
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
	<ItemCard {asset} compact={worn} selected={!worn && asset.wearing}>
		{#if worn}
			<span class="remove"><fa fa-xmark></fa></span>
		{:else if asset.wearing}
			<WearingMark />
		{/if}
	</ItemCard>
</button>

<style>
	button {
		min-width: 0;
		color: inherit;
		background: none;
		border: none;
		padding: 0;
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
	}
</style>
