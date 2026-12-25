<script lang="ts">
	import { interpolateLab } from "d3-interpolate"
	import type { Snippet } from "svelte"
	import type { ClassValue } from "svelte/elements"
	import { Tween } from "svelte/motion"
	import { MediaQuery } from "svelte/reactivity"
	import Dropdown from "#components/Dropdown.svelte"
	import { activeTab, type TabNavigation, tabNavItems } from "#components/TabData.ts"
	import { goto } from "$app/navigation"
	import { page } from "$app/state"

	let {
		tabData = $bindable(),
		justify = false,
		vertical = false,
		// keeps the selected tab in the URL, so reload, back and shared links show it. Off by default, so the tab is local state only
		syncUrl = false,
		compact = false,
		hrefForTab,
		tabSuffix,
		labelForTab,
		ariaLabel,
		class: class_ = ""
	}: {
		tabData: TabNavigation
		justify?: boolean
		vertical?: boolean
		syncUrl?: boolean
		compact?: boolean
		hrefForTab?(tab: string): string
		tabSuffix?: Snippet<[string]>
		// the text shown for a tab or group, as the name itself identifies it in the URL
		labelForTab?(tab: string): string
		ariaLabel?: string
		class?: ClassValue
	} = $props()

	let closeMenu: (() => void) | undefined

	function openMenu(close: () => void): void {
		if (closeMenu === close) return
		closeMenu?.()
		closeMenu = close
	}

	// prevents nested tabs from breaking
	$effect(() => {
		if (!hrefForTab) tabData.num = 0
	})

	let colour = new Tween("white", {
		duration: 200,
		interpolate: interpolateLab
	})

	// On phones a vertical nav is a single scrolling row, which would clip the group menus, so their tabs are listed directly
	const narrow = new MediaQuery("max-width: 767px", false)
	const items = $derived(
		tabNavItems(vertical && narrow.current ? { ...tabData, groups: undefined } : tabData)
	)

	let list = $state<HTMLUListElement>()

	// keeps the open tab on screen, without scrolling the page as scrollIntoView would
	$effect(() => {
		if (!vertical || !narrow.current || !list) return
		const tab = tabData.currentTab
		const item = list.querySelector<HTMLElement>(`[data-tab="${CSS.escape(tab)}"]`)
		if (!item) return
		const offset = item.getBoundingClientRect().left - list.getBoundingClientRect().left
		list.scrollLeft += offset - 32
	})

	// the URL is the source of truth when syncing, so back, forward and shared links all show the tab they name
	$effect(() => {
		if (hrefForTab || !syncUrl) return
		tabData.currentTab = activeTab(tabData.tabs, page.url.searchParams.get(tabData.name))
	})

	const ariaCurrent = (tab: string): "page" | undefined =>
		hrefForTab && tabData.currentTab === tab ? "page" : undefined

	const label = (tab: string): string => labelForTab?.(tab) ?? tab

	const tabHref = (tab: string): string => {
		if (hrefForTab) return hrefForTab(tab)
		const search = syncUrl
			? new URLSearchParams(page.url.search)
			: new URL(tabData.url).searchParams
		search.set(tabData.name, tab)
		return `?${search.toString()}`
	}

	const switchTab = (tab: string, e: MouseEvent) => {
		if (hrefForTab) return
		// modifier clicks are left to the browser when the tab is in the URL, such as opening it in a new one
		const modified = e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey
		if (syncUrl && modified) return
		e.preventDefault()
		// get css variable --hue
		const hue = getComputedStyle(document.body).getPropertyValue("--hue")
		colour.set(`hsl(${hue}, 100%, 60%)`, { duration: 0 })
		tabData.currentTab = tab
		colour.set("white")
		if (!syncUrl) return
		// navigates within the page, so the tab is kept in the URL without a full reload, and the scroll position and focus stay put
		// clicking the open tab again doesn't add a history entry, including the default tab, which has no parameter in the URL
		const openTab = activeTab(tabData.tabs, page.url.searchParams.get(tabData.name))
		if (openTab !== tab) goto(tabHref(tab), { reset: false })
	}
</script>

{#snippet tabLabel(tab: string)}
	{#if tabSuffix}
		<span class={["items-center gap-2", vertical ? "flex justify-between <md:gap-5" : "inline-flex"]}>
			{label(tab)}
			{@render tabSuffix(tab)}
		</span>
	{:else}
		{label(tab)}
	{/if}
{/snippet}

<!-- hoverMenu is for the group menus shown by CSS alone rather than the Dropdown component, which close once nothing in them has focus -->
{#snippet menuTab(tab: string, hoverMenu: boolean)}
	<li>
		<a
			class={[
				"tab block px-2 py-1 rounded-2 no-underline",
				{
					"font-bold accent-text": tabData.currentTab === tab,
					"text-start": hoverMenu
				}
			]}
			href={tabHref(tab)}
			aria-current={ariaCurrent(tab)}
			onclick={e => {
				switchTab(tab, e)
				if (hoverMenu) e.currentTarget.blur()
			}}>
			{#if hoverMenu}
				{@render tabLabel(tab)}
			{:else}
				<span class="block text-start">{@render tabLabel(tab)}</span>
			{/if}
		</a>
	</li>
{/snippet}

<ul
	bind:this={list}
	class={[
		"flex flex-wrap list-none min-w-28 shrink-0",
		vertical ? "vertical flex-col gap-2" : ["pl-0", !compact && "pb-6"],
		class_,
		{ justified: justify }
	]}
	role={hrefForTab ? undefined : "tablist"}
	aria-label={ariaLabel}>
	{#each items as item}
		{#if item.type === "group"}
			{const groupActive = $derived(
				item.name === tabData.currentTab ||
				item.tabs.includes(tabData.currentTab))}
			<li
				class={["item", vertical ? "rounded-2" : "p-1", { active: groupActive }]}
				style="border-bottom-color: {colour.current}"
				data-sveltekit-preload-data="false">
				{#if vertical || (hrefForTab && !tabData.tabs.includes(item.name))}
					<Dropdown class="w-full" align="start" pad={false} onOpen={openMenu}>
						{#snippet trigger({ expanded, toggle })}
							<button type="button" aria-expanded={expanded} onclick={toggle}
								class={["tab group-trigger w-full rounded-2", vertical ? "pl-4 py-2 text-start" : "px-3 py-1"]}>
								{label(item.name)}
							</button>
						{/snippet}
						<ul class="p-2 rounded-2">
							{#each item.tabs as tab}
								{@render menuTab(tab, false)}
							{/each}
						</ul>
					</Dropdown>
				{:else}
					<span class="dropdown">
						<a
							class={[
								"tab block bg-transparent no-underline rounded-2 cursor-pointer px-3 py-1",
								{ active: groupActive }
							]}
							href={tabHref(item.name)}
							aria-current={ariaCurrent(item.name)}
							tabindex="0"
							onclick={e => {
								// blur so the dropdown doesn't linger after selecting a group view
								switchTab(item.name, e)
								e.currentTarget?.blur()
							}}>
							{@render tabLabel(item.name)}
						</a>
						<div class="dropdown-content">
							<ul class="p-2 rounded-3">
								{#each item.tabs as tab}
									{@render menuTab(tab, true)}
								{/each}
							</ul>
						</div>
					</span>
				{/if}
			</li>
		{:else}
			<li
				data-tab={item.tab}
				class={[
					"item",
					vertical ? "rounded-2" : "p-1",
					{
						activetab: vertical && tabData.currentTab === item.tab,
						active: !vertical && tabData.currentTab === item.tab
					}
				]}
				style="border-bottom-color: {colour.current}"
				data-sveltekit-preload-data="false">
				<a
					class={[
						"block tab no-underline rounded-2",
						vertical ? "pl-4 py-2" : "px-3 py-1",
						{ active: tabData.currentTab === item.tab }
					]}
					href={tabHref(item.tab)}
					aria-current={ariaCurrent(item.tab)}
					onclick={e => switchTab(item.tab, e)}>
					{#if item.icon}
						<fa class="{item.icon} w-7 pr-2 text-center"></fa>
					{/if}
					{@render tabLabel(item.tab)}
				</a>
			</li>
		{/if}
	{/each}
</ul>

<style lang="postcss">
	.group-trigger {
		font: inherit;
		border-style: none;
		background: transparent;
		cursor: pointer;
	}
	.group-trigger[aria-expanded="true"] {
		background: hsla(var(--hue), 100%, 60%, 0.5);
	}
	/* Groups in a vertical nav open their menu beside it */
	.vertical :global([data-closed] > [data-dropdown-content]) {
		transition: none;
	}
	.vertical :global([data-dropdown-content]) {
		left: 100%;
		right: auto;
		top: 50%;
		transform: translateY(-50%);
		padding: 0.75rem;
		filter: drop-shadow(0 4px 8px #0008);
	}
	.vertical ul {
		display: grid;
		gap: 0.25rem;
		background: var(--accent);
		border: 1px solid var(--accent2);
	}
	.vertical ul .tab[aria-current="page"] {
		background: hsla(var(--hue), 100%, 60%, 0.5);
	}
	.vertical .item.active .group-trigger {
		background: var(--accent2);
	}
	@media (max-width: 767px) {
		ul.vertical {
			flex-direction: row;
			flex-wrap: nowrap;
			gap: 0.375rem;
			min-width: 0;
			overflow-x: auto;
			/* room for focus rings, and for the last tab to scroll clear of the fade */
			padding: 0.25rem 1.5rem 0.25rem 0.25rem;
			scrollbar-width: none;
			mask-image: linear-gradient(to right, #000 calc(100% - 1.5rem), transparent);
		}
		ul.vertical > .item {
			flex: none;
			background: var(--accent);
		}
		ul.vertical > .item.activetab {
			background: var(--accent2);
		}
		ul.vertical > .item > .tab {
			white-space: nowrap;
			padding-inline: 0.75rem;
		}
	}

	ul > .active.item {
		border-bottom-width: 2px;
		border-bottom-style: solid;
	}
	.activetab.item {
		background: var(--accent2);
	}

	.justified .item {
		flex-basis: 0;
		flex-grow: 1;
		text-align: center;
		width: 100%;
	}

	.item,
	.tab {
		transition: background-color 0.2s;
	}

	.tab {
		color: var(--light-text) !important;
		border-width: 0px 0px 2px !important;
		--un-ring-color: hsla(var(--hue), 75%, 45%, 0.5);
	}

	/* stop long labels like "T-Shirts" from wrapping in justified navs */
	.tab {
		white-space: nowrap;
	}
	.vertical .tab {
		white-space: normal;
	}

	:not(.activetab) > .tab,
	:not(.active) > .dropdown .tab {
		&:hover {
			background: hsla(var(--hue), 100%, 60%, 0.5);
		}
		&:active {
			background: hsla(var(--hue), 100%, 55%, 0.4);
		}
	}

	.dropdown-content {
		/* small gap below the trigger, transparent so the dropdown stays open while crossing it */
		padding-top: 0.35rem;
	}

	.dropdown-content .tab {
		--un-ring-color: hsla(var(--hue), 75%, 45%, 0.5);
		&:focus:not(:active) {
			@apply ring-2;
		}
	}

	.vertical .tab {
		@apply ring-offset-neutral-9;
		@media (prefers-reduced-motion: no-preference) {
			transition:
				all 0.3s,
				box-shadow 0.1s ease-in-out;
		}

		&:focus:not(:active) {
			@apply ring-2 ring-offset-2;
		}
		&:active {
			@apply ring-3;
		}
	}
</style>
