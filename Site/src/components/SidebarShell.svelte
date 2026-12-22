<script lang="ts">
	import type { ClassValue } from "svelte/elements"
	import type TabData from "#components/TabData.ts"
	import TabNav from "#components/TabNav.svelte"

	let {
		tabData = $bindable(),
		space = false,
		balanced = true,
		syncUrl = false,
		children,
		class: class_ = ""
	}: {
		tabData: ReturnType<typeof TabData>
		space?: boolean
		balanced?: boolean
		syncUrl?: boolean
		children?: import("svelte").Snippet
		class?: ClassValue
	} = $props()
</script>

<div class={[
	"flex <md:flex-wrap",
	space ? "px-4" : ["ctnr", balanced && "max-w-240", class_],
	!balanced && "md:gap-x-8"
]}>
	<TabNav
		bind:tabData
		{syncUrl}
		vertical
		class={["w-full md:w-75 pr-4 pb-6", { "pl-0": balanced && !space }]} />
	{#if balanced}
		<div class="flex w-full justify-center">
			<div class={["w-full", { ["max-w-240 " + class_]: space }]}>
				{@render children?.()}
			</div>
			<!-- I know this looks like a hack but it works like a charm -->
			<div class="<md:hidden shrink-9999 w-75	min-w-4"></div>
		</div>
	{:else}
		{@render children?.()}
	{/if}
</div>
