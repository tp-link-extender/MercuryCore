<script lang="ts">
	import type { ClassValue } from "svelte/elements"
	import type TabData from "#components/TabData.ts"
	import TabNav from "#components/TabNav.svelte"

	let {
		tabData = $bindable(),
		syncUrl = false,
		labelForTab,
		children,
		class: class_ = ""
	}: {
		tabData: ReturnType<typeof TabData>
		syncUrl?: boolean
		labelForTab?(tab: string): string
		children?: import("svelte").Snippet
		class?: ClassValue
	} = $props()
</script>

<div class="ctnr flex <md:flex-col <md:gap-3 md:gap-x-8">
	<!-- A single tab offers no choice, and would only repeat the page title -->
	{#if tabData.tabs.length > 1}
		<TabNav bind:tabData {syncUrl} {labelForTab} vertical class="w-full md:w-75 pl-0 pr-4 pb-6" />
	{/if}
	<div class={["w-full min-w-0", class_]}>
		{@render children?.()}
	</div>
</div>
