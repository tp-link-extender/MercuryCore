<script lang="ts">
	import Head from "#components/Head.svelte"
	import Pagination from "#components/Pagination.svelte"
	import { page } from "$app/state"
	import PlaceCard from "./PlaceCard.svelte"

	const { data } = $props()
</script>

<Head name={data.siteName} title="Discover" />

<div class="ctnr">
	<div class="flex pb-12 gap-4 <sm:flex-wrap">
		<div class="flex w-full sm:w-1/2">
			<h1 class="pr-6">Games</h1>
			<a
				href={data.creationIssue ? undefined : "/games/create"}
				class="btn btn-primary"
				aria-disabled={data.creationIssue ? true : undefined}
				role={data.creationIssue ? "link" : undefined}
				title={data.creationIssue}>
				<fa fa-plus class="pr-2"></fa>
				Create
			</a>
		</div>
	</div>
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
