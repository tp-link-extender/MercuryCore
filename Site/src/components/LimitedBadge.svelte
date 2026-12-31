<script lang="ts">
	import SerialBadge from "#components/SerialBadge.svelte"
	import { m } from "#lib/paraglide/messages.js"

	const { large = false, serial, wardrobe = false, detail = false, preview = false }: { large?: boolean; serial?: number; wardrobe?: boolean; detail?: boolean; preview?: boolean } = $props()
</script>

<span class={[
	"absolute flex max-w-full flex-wrap justify-end gap-1 font-bold leading-tight pointer-events-none",
	preview ? "left-2.75 bottom-2.75 text-xs" : detail ? "left-3 top-3 text-sm" : wardrobe ? "left-1.75 bottom-1.75 text-10px" : large ? "bottom-2.5 right-2.5 text-base" : "bottom-0 right-0 text-11px"
]}>
	{#if serial != null}
		<SerialBadge {serial} />
	{/if}
	<span class={["limited rounded text-white shadow-sm", large ? "px-3 py-1" : "px-1.5 py-0.5", { wardrobe: wardrobe || detail || preview }]}>
		{m.catalog_limited()}
	</span>
</span>

<style>
	.limited {
		background: hsl(var(--hue) 85 55);
	}
	.limited.wardrobe { background: #402d60; color: #deceff; }
</style>
