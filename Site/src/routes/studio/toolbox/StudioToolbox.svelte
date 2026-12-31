<script lang="ts">
	
	import Asset from "#components/Asset.svelte"
	import Head from "#components/Head.svelte"
	import Pagination from "#components/Pagination.svelte"
	import SearchInput from "#components/SearchInput.svelte"
	import { linkedTabData } from "#components/TabData.ts"
	import TabNav from "#components/TabNav.svelte"
	import { assetSearchLimit } from "#lib/assetSearch.ts"
	import { libraryTabs } from "#lib/assetTypes.ts"
	import { libraryLabels } from "#lib/libraryLabels.ts"
	import { m } from "#lib/paraglide/messages.js"
	import { resultRange } from "#lib/resultRange.ts"
import { tooltip } from "#lib/ui/tooltip.ts"
	import { type Filters, isFreeListing, type ToolboxPage, toolboxLink } from "./browse.ts"

	const { account, currency, filters, issue, name, results, url }: {
		account?: number
		currency: string
		filters: Filters
		issue?: string
		name: string
		results?: ToolboxPage
		url: string
	} = $props()
	const categories = $derived(libraryLabels())
	const tabs = $derived([m.toolbox_my_assets(), m.nav_library()])
	const tabData = $derived(linkedTabData(url, tabs, tabs[filters.library ? 1 : 0]))
	const hrefForTab = (tab: string): string =>
		toolboxLink({ ...filters, library: tab === tabs[1], page: 1 })
</script>

<Head name={m.client_studio_title({ siteName: name })} title={m.toolbox_title()} />
<main data-account={account}>
	{#if filters.legacy}
		<dialog data-scripts={m.toolbox_enable_scripts()} data-error={m.toolbox_action_failed()}>
			<p></p>
			<form method="dialog">
				<button value="no">{m.toolbox_no()}</button>
				<button value="close">{m.comment_cancel()}</button>
				<button value="yes">{m.toolbox_yes()}</button>
			</form>
		</dialog>
	{/if}
	<TabNav {tabData} {hrefForTab} justify compact ariaLabel={m.toolbox_title()} />
	<form action="/studio/toolbox" method="get">
		{#if filters.legacy}<input type="hidden" name="studio" value="2013" />{/if}
		<input type="hidden" name="tab" value={filters.library ? "library" : "mine"} />
		<input type="hidden" name="category" value={filters.category} />
		{#if filters.paid}<input type="hidden" name="paid" value="1" />{/if}
		<div class="controls">
			<div>
				<details>
					<summary {@attach tooltip} data-tooltip={m.toolbox_category()}>{categories[filters.category]}</summary>
					<div class="options">
						{#each libraryTabs as category}
							<a href={toolboxLink({ ...filters, category, page: 1 })}
								aria-current={category === filters.category ? "true" : undefined}>{categories[category]}</a>
						{/each}
					</div>
				</details>
			</div>
			<div><SearchInput name="q" maxlength={assetSearchLimit} label={m.search_label()} value={filters.search} /></div>
		</div>
		<div class="summary">
			{#if filters.library}
				<a class="paid" aria-current={filters.paid ? "true" : undefined}
					href={toolboxLink({ ...filters, paid: !filters.paid, page: 1 })}>
					<span aria-hidden="true">{filters.paid ? "✓" : ""}</span> {m.toolbox_paid()}
				</a>
			{/if}
			{#if results}{resultRange(results.offset, results.assets.length, results.resultCount)}{/if}
		</div>
	</form>
	{#if issue}
		<p role="alert">{issue} <a href={toolboxLink(filters)}>{m.studio_retry()}</a></p>
	{:else if results?.assets.length}
		<div class="assets">
			{#each results.assets as asset, num (asset.id)}
				{const free = $derived(isFreeListing(asset))}
				<div class="slot" data-toolbox-id={asset.owned || (filters.library && free) ? asset.id : undefined}>
					<Asset {asset} {num} catalog total={results.assets.length} symbol={currency}
						preview={asset.preview}
						priceLabel={asset.owned ? m.toolbox_owned() : free ? m.toolbox_free() : undefined}>
						{#if !asset.owned && asset.forSale}
							<button type="button" class="acquire" data-toolbox-id={asset.id} data-price={asset.price}
								data-confirm={free ? m.toolbox_confirm_get({ name: asset.name })
									: m.toolbox_confirm_purchase({ name: asset.name, price: currency + asset.price })}>
								{free ? m.toolbox_get() : m.toolbox_purchase()}
							</button>
						{/if}
					</Asset>
				</div>
			{/each}
		</div>
		{#if results.pages > 1}
			<Pagination totalPages={results.pages} baseUrl={new URL(toolboxLink(filters), url).href} />
		{/if}
	{:else}
		<p>{m.catalog_empty()}</p>
	{/if}
</main>
