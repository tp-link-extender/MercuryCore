<script lang="ts">
	import Asset from "#components/Asset.svelte"
	import Pagination from "#components/Pagination.svelte"
	import { m } from "#lib/paraglide/messages.js"
	import { resultRange } from "#lib/resultRange.ts"
	import type { PageData } from "./$types"

	const { data }: { data: PageData } = $props()
</script>

<div>
	<div class="grey-text text-right text-sm tabular-nums pb-2" aria-live="polite">
		{resultRange(data.offset, data.assets.length, data.resultCount)}
	</div>
	{#if data.assets.length}
		<div class="grid gap-x-4 gap-y-2.5 grid-cols-2 sm:grid-cols-3 lg:grid-cols-5">
			{#each data.assets as asset, num (asset.id)}
				<Asset catalog {asset} {num} total={data.assets.length} symbol={data.currencySymbol} />
			{/each}
		</div>
		<Pagination totalPages={data.pages} />
	{:else}
		<h2 class="pt-12 text-center">{m.catalog_empty()}</h2>
	{/if}
</div>
