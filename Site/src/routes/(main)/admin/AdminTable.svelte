<script lang="ts">
	import type { Snippet } from "svelte"
	import type { ClassValue } from "svelte/elements"

	const { headings, striped = false, class: class_, children }: {
		headings?: string[]
		/** Changes the colour of every second row. */
		striped?: boolean
		class?: ClassValue
		children: Snippet
	} = $props()
</script>

<div class="overflow-x-auto">
	<table class={["w-full", class_]}>
		{#if headings}
			<thead>
				<tr>
					{#each headings as heading}
						<th scope="col">{heading}</th>
					{/each}
				</tr>
			</thead>
		{/if}
		<tbody class={{ striped }}>
			{@render children()}
		</tbody>
	</table>
</div>

<style>
	.striped > :global(tr:nth-child(2n-1)) {
		background: var(--darker);
	}
</style>
