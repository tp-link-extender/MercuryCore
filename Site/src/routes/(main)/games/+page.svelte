<script lang="ts">
	import Head from "#components/Head.svelte"
	import Pagination from "#components/Pagination.svelte"
	import { page } from "$app/state"
	import PlaceCard from "./PlaceCard.svelte"

	const { data } = $props()
</script>

<Head name={data.siteName} title="Discover" />

<div class="ctnr">
	<h1 class="pb-12">Games</h1>
	{#if data.places.length > 0}
		<div class="flex flex-wrap gap-4 justify-center">
			{#each data.places as place, num (place.id)}
				<PlaceCard {place} {num} total={data.places.length} />
			{/each}
		</div>
		{#key page.url}
			<Pagination totalPages={data.pages} />
		{/key}
	{:else}
		<h2 class="text-center">No games yet.</h2>
		<h3 class="pt-4 text-center">Be the first to create one!</h3>
	{/if}
</div>
