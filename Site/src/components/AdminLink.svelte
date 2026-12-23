<script lang="ts">
	import type { Snippet } from "svelte"
	import type { ClassValue } from "svelte/elements"
	import fade from "#lib/fade.ts"

	const {
		num,
		total,
		href,
		iconClass,
		name,
		children
	}: {
		num: number
		total: number
		href: string
		iconClass: ClassValue
		name: string
		children?: Snippet
	} = $props()
</script>

<a
	in:fade|global={{ num, total, duration: 300 }}
	{href}
	class="light-text no-underline">
	<div class="card bg-a light-text p-4 py-6 text-center">
		<fa class={["text-10", iconClass]} aria-hidden="true"></fa>
		<div class="text-xl pt-4">
			{name}
		</div>
		{@render children?.()}
	</div>
</a>

<style>
	a .card {
		border: 1px solid var(--accent2);
		transition: background-color 0.2s;
	}
	a:hover .card {
		background-color: var(--background) !important;
	}
</style>
