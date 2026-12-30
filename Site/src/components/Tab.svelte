<script lang="ts">
	import type { Snippet } from "svelte"
	import type { ClassValue } from "svelte/elements"
	import { fade } from "svelte/transition"

	let {
		tabData = $bindable(),
		linked = false,
		keepMounted = false,
		children,
		class: class_ = ""
	}: {
		tabData: {
			tabs: string[]
			currentTab: string
			num: number
		}
		linked?: boolean
		keepMounted?: boolean
		children?: Snippet
		class?: ClassValue
	} = $props()

	const num = ++tabData.num
	const active = $derived(tabData.currentTab === tabData.tabs[num - 1])
	const panelAttributes = Object.freeze({ role: "tabpanel", tabindex: 0 } as const)
</script>

{#if active || keepMounted}
	<div
		hidden={!active}
		class={["w-full", class_, { retained: keepMounted }]}
		{...(linked ? {} : panelAttributes)}
		in:fade={{ duration: keepMounted ? 0 : 200 }}>
		{@render children?.()}
	</div>
{/if}

<style>
	@media (prefers-reduced-motion: no-preference) {
		.retained:not([hidden]) { animation: appear 200ms ease-out; }
	}
	@keyframes appear {
		from { opacity: 0; }
		to { opacity: 1; }
	}
</style>
