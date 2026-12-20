<script lang="ts">
	import { untrack } from "svelte"
	import Head from "#components/Head.svelte"
	import SearchInput from "#components/SearchInput.svelte"
	import { linkedTabData } from "#components/TabData.ts"
	import TabNav from "#components/TabNav.svelte"
	import { formatNumber } from "#lib/i18n.ts"
	import { m } from "#lib/paraglide/messages.js"
	import { useSearchNavigation } from "#lib/ui/useSearchNavigation.ts"
	import type { PageProps } from "./$types"
	import Assets from "./Assets.svelte"

	const { data }: PageProps = $props()
	const labels = $derived({
		Faces: m.catalog_faces(),
		Gear: m.catalog_gear(),
		Hats: m.catalog_hats(),
		Heads: m.catalog_heads(),
		Packages: m.catalog_packages(),
		Pants: m.catalog_pants(),
		Shirts: m.catalog_shirts(),
		"T-Shirts": m.catalog_tshirts(),
	})
	const tabs = ["Hats", "Packages", "Heads", "Faces", "T-Shirts", "Shirts", "Pants", "Gear"] as const
	const tabData = $derived({
		...linkedTabData(data.url, tabs.map(tab => labels[tab]), labels[data.tab as keyof typeof labels]),
		groups: [
			{ name: m.catalog_body(), tabs: [labels.Heads, labels.Faces] },
			{ name: m.catalog_clothing(), tabs: [labels["T-Shirts"], labels.Shirts, labels.Pants] },
		],
	})

	let filters = $state(untrack(() => ({ ...data.filters })))
	const hasFilters = $derived(
		filters.descending || filters.from > 0 || filters.to < 999 || filters.offsale || filters.limited
	)
	const search = useSearchNavigation(() => {
		filters = { ...data.filters }
	})

	function href(tab: string): string {
		const params = new URLSearchParams({ tab })
		if (filters.search.trim()) params.set("q", filters.search.trim())
		if (filters.descending) params.set("sort", "highest")
		if (filters.from) params.set("from", String(filters.from))
		if (filters.to < 999) params.set("to", String(filters.to))
		if (filters.offsale) params.set("offsale", "1")
		if (filters.limited) params.set("limited", "1")
		return `/catalog?${params}`
	}

	const tabHref = (label: string): string =>
		href(tabs.find(tab => labels[tab] === label) ?? "Hats")

	function update(delay = 0): void {
		search.schedule(() => {
			search.submit(filters.search, href(data.tab))
		}, delay)
	}

	function resetFilters(): void {
		filters = {
			descending: false,
			from: 0,
			limited: false,
			offsale: false,
			search: filters.search,
			to: 999,
		}
		update()
	}
</script>

<Head name={data.siteName} title={m.nav_catalog()} />

<div class="ctnr catalog light-text">
	<h1 class="text-center pb-8">{m.nav_catalog()}</h1>
	<header class="grid sm:grid-cols-[1fr_1.05fr] items-center gap-3 pb-2">
		<h2 class="text-[2em] font-light leading-[1.2]">{tabData.currentTab}</h2>
		<form role="search" onsubmit={event => {
			event.preventDefault()
			update()
		}}>
			<SearchInput
				name="q"
				class="w-full h-10 px-4"
				label={m.search_label()}
				maxlength={100}
				bind:value={filters.search}
				oninput={() => update(300)} />
		</form>
	</header>

	<div class="grid md:grid-cols-[9.25rem_minmax(0,1fr)] gap-7 md:gap-x-12">
		<aside class="flex flex-col gap-5 md:pt-7">
			<nav aria-label={m.nav_catalog()} data-sveltekit-reset="false">
				<TabNav {tabData} hrefForTab={tabHref} sideIndicator />
			</nav>
			<section class="grid gap-3 pt-3" aria-labelledby="filters">
				<h2 class="text-base font-normal" id="filters">{m.catalog_filters()}</h2>
				<select aria-labelledby="filters" bind:value={filters.descending} onchange={() => update()}>
					<option value={false}>{m.catalog_lowest()}</option>
					<option value={true}>{m.catalog_highest()}</option>
				</select>
				<label>
					<span>{m.catalog_from()} <output>{formatNumber(filters.from)}</output></span>
					<input type="range" min="0" max="999" value={filters.from}
						oninput={event => {
							filters.from = Math.min(event.currentTarget.valueAsNumber, filters.to)
							event.currentTarget.valueAsNumber = filters.from
							update(250)
						}} />
				</label>
				<label>
					<span>{m.catalog_to()} <output>{formatNumber(filters.to)}</output></span>
					<input type="range" min="0" max="999" value={filters.to}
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
				<label class="flex items-center gap-2">
					<input type="checkbox" bind:checked={filters.limited} onchange={() => update()} />
					{m.catalog_limited()}
				</label>
				{#if hasFilters}
					<button type="button" class="col-span-full justify-self-start reset-filters" onclick={resetFilters}>
						{m.catalog_reset_filters()}
					</button>
				{/if}
			</section>
		</aside>
		<Assets {data} />
	</div>
</div>

<style>
	.catalog {
		max-width: 70rem;
	}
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
	input[type="range"] {
		background: transparent;
		border: none;
		appearance: auto;
		color-scheme: dark;
		accent-color: var(--accent-primary, #8951ed);
		width: 100%;
		cursor: pointer;
	}
	@media (max-width: 767px) {
		section {
			grid-template-columns: repeat(2, minmax(0, 1fr));
			align-items: center;
		}
	}
</style>
