<script lang="ts">
	import { untrack } from "svelte"
	import Asset from "#components/Asset.svelte"
	import Head from "#components/Head.svelte"
	import Pagination from "#components/Pagination.svelte"
	import SearchInput from "#components/SearchInput.svelte"
	import { linkedTabData } from "#components/TabData.ts"
	import TabNav from "#components/TabNav.svelte"
	import { assetSearchLimit } from "#lib/assetSearch.ts"
	import { libraryTabs } from "#lib/assetTypes.ts"
	import { formatNumber } from "#lib/i18n.ts"
	import { libraryLabels } from "#lib/libraryLabels.ts"
	import { m } from "#lib/paraglide/messages.js"
	import { resultRange } from "#lib/resultRange.ts"
	import type { AssetBrowsePage } from "#lib/server/assetBrowse.ts"
	import { useSearchNavigation } from "#lib/ui/useSearchNavigation.ts"

	const { data, section }: {
		data: AssetBrowsePage & {
			currencySymbol: string
			siteName: string
			url: string
		}
		section: "catalog" | "library"
	} = $props()
	const isLibrary = $derived(section === "library")
	const title = $derived(isLibrary ? m.nav_library() : m.nav_catalog())
	const labels = $derived({
		...libraryLabels(),
		Faces: m.catalog_faces(),
		Gear: m.catalog_gear(),
		Hats: m.catalog_hats(),
		Heads: m.catalog_heads(),
		Packages: m.catalog_packages(),
		Pants: m.catalog_pants(),
		Shirts: m.catalog_shirts(),
		"T-Shirts": m.catalog_tshirts(),
	})
	const tabs = $derived(isLibrary
		? libraryTabs
		: ["Hats", "Packages", "Heads", "Faces", "T-Shirts", "Shirts", "Pants", "Gear"] as const
	)
	const tabData = $derived({
		...linkedTabData(data.url, tabs.map(tab => labels[tab]), labels[data.tab as keyof typeof labels]),
		groups: isLibrary ? undefined : [
			{ name: m.catalog_body(), tabs: [labels.Heads, labels.Faces] },
			{ name: m.catalog_clothing(), tabs: [labels["T-Shirts"], labels.Shirts, labels.Pants] },
		],
	})

	let filters = $state(untrack(() => ({ ...data.filters })))
	const hasFilters = $derived(
		filters.sort !== "recent" || filters.from > 0 || filters.to < 999 || filters.offsale || (!isLibrary && filters.limited)
	)
	const search = useSearchNavigation(() => {
		filters = { ...data.filters }
	})

	function href(tab: string): string {
		const params = new URLSearchParams({ tab })
		if (filters.search.trim()) params.set("q", filters.search.trim())
		if (filters.sort !== "recent") params.set("sort", filters.sort)
		if (filters.from) params.set("from", String(filters.from))
		if (filters.to < 999) params.set("to", String(filters.to))
		if (filters.offsale) params.set("offsale", "1")
		if (!isLibrary && filters.limited) params.set("limited", "1")
		return `/${section}?${params}`
	}

	const tabHref = (label: string): string =>
		href(tabs.find(tab => labels[tab] === label) ?? tabs[0])

	function update(delay = 0): void {
		search.schedule(() => {
			search.submit(filters.search, href(data.tab))
		}, delay)
	}

	function resetFilters(): void {
		filters = {
			from: 0,
			limited: false,
			offsale: false,
			search: filters.search,
			sort: "recent",
			to: 999,
		}
		update()
	}
</script>

<Head name={data.siteName} {title} />

<div class="ctnr light-text">
	<h1 class="pb-8">{title}</h1>
	<header class="grid sm:grid-cols-[1fr_1.05fr] items-center gap-3 pb-2">
		<h2 class="text-xl">{tabData.currentTab}</h2>
		<form role="search" onsubmit={event => {
			event.preventDefault()
			update()
		}}>
			<SearchInput
				name="q"
				class="w-full h-10 px-4"
				label={m.search_label()}
				maxlength={assetSearchLimit}
				bind:value={filters.search}
				oninput={() => update(300)} />
		</form>
	</header>

	<div class="grid grid-cols-[minmax(0,1fr)] md:grid-cols-[9.25rem_minmax(0,1fr)] gap-7 md:gap-x-12">
		<aside class="flex min-w-0 flex-col gap-5 md:pt-7">
			<nav aria-label={title} data-sveltekit-reset="false">
				<TabNav {tabData} hrefForTab={tabHref} vertical />
			</nav>
			{#if isLibrary}
				<a href="/develop" class="btn btn-sm btn-primary text-center">
					<fa fa-plus class="pr-2" aria-hidden="true"></fa>
					{m.library_create_new()}
				</a>
			{/if}
			<section class="grid gap-3 pt-3" aria-labelledby="filters">
				<h2 class="text-base font-normal" id="filters">{m.catalog_filters()}</h2>
				<select aria-labelledby="filters" bind:value={filters.sort} onchange={() => update()}>
					<option value="recent">{m.catalog_recently_added()}</option>
					<option value="lowest">{m.catalog_lowest()}</option>
					<option value="highest">{m.catalog_highest()}</option>
				</select>
				<label>
					<span>{m.catalog_from()} <output>{formatNumber(filters.from)}</output></span>
					<input type="range" min="0" max="999" value={filters.from}
						style="--fill: {(filters.from / 999) * 100}%"
						oninput={event => {
							filters.from = Math.min(event.currentTarget.valueAsNumber, filters.to)
							event.currentTarget.valueAsNumber = filters.from
							update(250)
						}} />
				</label>
				<label>
					<span>{m.catalog_to()} <output>{formatNumber(filters.to)}</output></span>
					<input type="range" min="0" max="999" value={filters.to}
						style="--fill: {(filters.to / 999) * 100}%"
						oninput={event => {
							filters.to = Math.max(event.currentTarget.valueAsNumber, filters.from)
							event.currentTarget.valueAsNumber = filters.to
							update(250)
						}} />
				</label>
				<label class="flex items-center gap-2">
					<input type="checkbox" bind:checked={filters.offsale} onchange={() => update()} />
					{m.catalog_offsale()}
				</label>
				{#if !isLibrary}
					<label class="flex items-center gap-2">
						<input type="checkbox" bind:checked={filters.limited} onchange={() => update()} />
						{m.catalog_limited()}
					</label>
				{/if}
				{#if hasFilters}
					<button type="button" class="col-span-full justify-self-start reset-filters" onclick={resetFilters}>
						{m.catalog_reset_filters()}
					</button>
				{/if}
			</section>
		</aside>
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
	</div>
</div>

<style>
	header :global(input[type="search"])::placeholder {
		color: var(--light-text);
		opacity: 1;
	}
	section {
		border-top: 1px solid var(--accent2);
	}
	.reset-filters {
		padding: 0;
		border: none;
		background: transparent;
		color: hsl(var(--hue) 100% 66%);
		font-size: 0.875rem;
		cursor: pointer;
	}
	.reset-filters:hover {
		text-decoration: underline;
	}
	select {
		padding: 0.375rem 1.5rem 0.375rem 0.375rem;
		font-size: 0.8125rem;
	}
	label span {
		display: flex;
		justify-content: space-between;
	}
	/* Drawn here, as browsers may give a native slider a light track even in a dark colour scheme */
	input[type="range"] {
		appearance: none;
		background: transparent;
		border: none;
		padding: 0;
		height: 1rem;
		width: 100%;
		cursor: pointer;
		--colour: var(--accent-primary, #8951ed);
		--track: linear-gradient(to right, var(--colour) var(--fill), var(--accent2) var(--fill));
	}
	input[type="range"]::-webkit-slider-runnable-track {
		height: 0.375rem;
		border-radius: 1rem;
		background: var(--track);
	}
	input[type="range"]::-webkit-slider-thumb {
		appearance: none;
		width: 1rem;
		height: 1rem;
		/* centres the thumb on the thinner track */
		margin-top: -0.3125rem;
		border-radius: 50%;
		background: var(--colour);
	}
	input[type="range"]::-moz-range-track {
		height: 0.375rem;
		border-radius: 1rem;
		background: var(--track);
	}
	input[type="range"]::-moz-range-thumb {
		width: 1rem;
		height: 1rem;
		border: none;
		border-radius: 50%;
		background: var(--colour);
	}
	@media (max-width: 767px) {
		section {
			grid-template-columns: repeat(2, minmax(0, 1fr));
			align-items: center;
		}
	}
</style>
