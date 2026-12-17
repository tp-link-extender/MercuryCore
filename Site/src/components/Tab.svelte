<script lang="ts">
	import type { Snippet } from "svelte"
	import type { ClassValue } from "svelte/elements"
	import { fade } from "svelte/transition"

	let {
		tabData = $bindable(),
		linked = false,
		children,
		class: class_ = ""
	}: {
		tabData: {
			tabs: string[]
			currentTab: string
			num: number
		}
		linked?: boolean
		children?: Snippet
		class?: ClassValue
	} = $props()

	const num = ++tabData.num
	const panelAttributes = Object.freeze({ role: "tabpanel", tabindex: 0 } as const)
</script>

{#if tabData.currentTab === tabData.tabs[num - 1]}
	<div
		class={["w-full", class_]}
		{...(linked ? {} : panelAttributes)}
		in:fade={{ duration: 200 }}>
		{@render children?.()}
	</div>
{/if}
