<script lang="ts">
	import type { ClassValue } from "svelte/elements"

	const { count, class: class_ = "" }: { count: number; class?: ClassValue } = $props()
</script>

{#if count > 0}
	<span
		class={[
			"notification-count inline-flex h-4 min-w-4 items-center justify-center rounded bg-red-700 px-0.5 text-0.625rem leading-none font-bold text-white",
			class_
		]}
		aria-hidden="true">{count > 99 ? "99+" : count}</span>
{/if}
