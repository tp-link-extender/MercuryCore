<script lang="ts">
	import ExplicitBadge from "./ExplicitBadge.svelte"

	const { title, playing, explicit }: { title: string; playing: boolean; explicit?: boolean } = $props()
	let width = $state(0)
	let available = $state(0)
	const scroll = $derived(available > 0 && width > available)
</script>

<span class={["track", { playing }]} aria-hidden="true">
	<span class="wave"><i></i><i></i><i></i></span>
	<span class="window" bind:clientWidth={available}>
		<span class={["belt", { scroll }]} style:animation-duration="{(width + 26) / 32}s" bind:offsetWidth={width}>
			{title}
			{#if scroll}<span class="copy">{title}</span>{/if}
		</span>
	</span>
	{#if explicit}<ExplicitBadge />{/if}
</span>

<style>
	.track { display: flex; align-items: center; gap: 7px; max-width: 100%; min-width: 0; font-weight: 700; }
	.wave { display: flex; align-items: center; gap: 2px; height: 16px; flex: none; }
	i { width: 3px; height: 9px; background: currentColor; border-radius: 3px; animation: beat 1.15s ease-in-out infinite alternate; }
	i:nth-child(2) { height: 15px; animation-delay: -.72s; }
	i:last-child { height: 12px; animation-delay: -.35s; }
	.playing .wave { color: #c4acff; }
	.playing i { animation-duration: .44s; }
	.window { min-width: 0; overflow: hidden; white-space: nowrap; text-align: left; }
	.belt { position: relative; display: block; width: max-content; }
	.copy { position: absolute; left: calc(100% + 26px); top: 0; }
	.scroll { animation: marquee linear infinite; }
	@keyframes marquee { to { transform: translateX(calc(-100% - 26px)); } }
	@keyframes beat { 0% { transform: scaleY(.45); } 50% { transform: scaleY(1); } 100% { transform: scaleY(.62); } }
	@media (prefers-reduced-motion: reduce) {
		i, .scroll { animation: none; }
		.copy { display: none; }
		.belt { width: auto; white-space: normal; overflow-wrap: anywhere; text-align: center; display: -webkit-box; line-clamp: 2; -webkit-line-clamp: 2; -webkit-box-orient: vertical; }
	}
</style>
