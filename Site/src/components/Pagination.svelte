<script lang="ts">
	
	import { pageNumber } from "#lib/pageNumber.ts"
import { m } from "#lib/paraglide/messages.js"
	import { page } from "$app/state"

	const { totalPages, baseUrl }: { totalPages: number; baseUrl?: string } = $props()
	const currentUrl = $derived(baseUrl ? new URL(baseUrl) : page.url)

	function getNewUrl(p: number) {
		const url = new URL(currentUrl.href)
		url.searchParams.set("p", p.toString())
		return url.pathname + url.search
	}
	const currentPage = $derived(pageNumber(currentUrl.searchParams.get("p")))
	const prevPage = $derived(currentPage - 1)
	const nextPage = $derived(currentPage + 1)

	type Page = number | null

	const pages: Page[] = $derived.by(() => {
		const list: Page[] = [1]
		if (currentPage > 2) list.push(0)
		if (currentPage !== 1 && currentPage !== totalPages)
			list.push(currentPage)
		if (currentPage + 1 < totalPages) list.push(0)
		if (totalPages > 1) list.push(totalPages)

		return list
	})

	const disabled = "opacity-50 pointer-events-none"
</script>

<!-- A single page needs no controls, unless the URL points past it and a way back is needed -->
{#if totalPages > 1 || currentPage > 1}
	<nav class="flex justify-center gap-2 pt-6" aria-label={m.pagination_label()}>
		{#if prevPage >= 1}
			<a
				href={getNewUrl(prevPage)}
				class="btn btn-secondary"
				aria-label={m.pagination_previous()}>
				<fa fa-arrow-left></fa>
			</a>
		{:else}
			<span
				role="link"
				aria-disabled="true"
				aria-label={m.pagination_previous()}
				class={["btn btn-secondary", disabled]}>
				<fa fa-arrow-left></fa>
			</span>
		{/if}
		{#each pages as p}
			{#if p}
				<a
					href={getNewUrl(p)}
					aria-current={p === currentPage ? "page" : undefined}
					class="btn btn-tertiary {p === currentPage ? disabled : ''}">
					{p}
				</a>
			{:else}
				<span>...</span>
			{/if}
		{/each}
		{#if nextPage <= totalPages}
			<a
				href={getNewUrl(nextPage)}
				class="btn btn-secondary"
				aria-label={m.pagination_next()}>
				<fa fa-arrow-right></fa>
			</a>
		{:else}
			<span
				role="link"
				aria-disabled="true"
				aria-label={m.pagination_next()}
				class={["btn btn-secondary", disabled]}>
				<fa fa-arrow-right></fa>
			</span>
		{/if}
	</nav>
{/if}
