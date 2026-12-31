<script lang="ts">
	import { encode } from "#lib/urlName.ts"
	import type { PageData } from "./$types"

	const { items }: { items: PageData["asset"]["items"] } = $props()
</script>

<div class="grid gap-4 grid-cols-2 xl:grid-cols-6 md:grid-cols-4 sm:grid-cols-3">
	{#each items as item}
		{const itemUrl = $derived(`/catalog/${item.id}/${encode(item.name)}`)}
		<a
			href={itemUrl}
			class="contents-item card bg-a p-4 no-underline text-center"
			aria-label={item.name}>
			<div class="pb-4">
				<img
					src="{itemUrl}/icon?v={item.iconVersion}"
					loading="lazy"
					alt={item.name}
					class="w-85%" />
			</div>
			<span>{item.name}</span>
		</a>
	{/each}
</div>

<style>
	.contents-item {
		border: 1px solid var(--accent2);
		transition: 0.3s;
		&:hover {
			background: var(--darker) !important;
		}
	}
</style>
