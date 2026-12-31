<script lang="ts">
	import { type Snippet, tick } from "svelte"
	import type { ClassValue } from "svelte/elements"
	import { prefersReducedMotion } from "svelte/motion"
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
		pills = false,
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
		pills?: boolean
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

	let list = $state<HTMLUListElement>()
	const narrow = new MediaQuery("max-width: 767px", false)

	// Slide the underline only when the tabs are on the same row.
	$effect.pre(() => {
		const selected = tabData.currentTab
		if (vertical || pills || narrow.current || !list || prefersReducedMotion.current) return
		const previous = list.querySelector(".item.active")?.getBoundingClientRect()
		if (!previous?.width) return
		tick().then(() => {
			const next = list?.querySelector(".item.active")
			if (!next || tabData.currentTab !== selected) return
			const bounds = next.getBoundingClientRect()
			if (!bounds.width || Math.abs(bounds.bottom - previous.bottom) > 2) return
			if (previous.left === bounds.left && previous.width === bounds.width) return
			next.animate([
				{ transform: `translateX(${previous.left - bounds.left}px) scaleX(${previous.width / bounds.width})` },
				{ transform: "none" },
			], { duration: 240, easing: "cubic-bezier(.22,.8,.25,1)", pseudoElement: "::after" })
		})
	})

	// On phones a vertical nav is a single scrolling row, which would clip the group menus, so their tabs are listed directly
	const items = $derived(
		tabNavItems(narrow.current ? { ...tabData, groups: undefined } : tabData)
	)

	// keeps the open tab on screen, without scrolling the page as scrollIntoView would
	$effect(() => {
		if ((!narrow.current && !pills) || !list) return
		const tab = tabData.currentTab
		const item = list.querySelector<HTMLElement>(`[data-tab="${CSS.escape(tab)}"]`)
		if (!item) return
		const offset = item.getBoundingClientRect().left - list.getBoundingClientRect().left
		if (offset < 0 || offset + item.offsetWidth > list.clientWidth) list.scrollLeft += offset - 32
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
		tabData.currentTab = tab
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
		vertical ? "vertical flex-col gap-2" : ["horizontal pl-0", !compact && "spaced"],
		class_,
		{ justified: justify, pills }
	]}
	role={hrefForTab ? undefined : "tablist"}
	aria-label={ariaLabel}>
	{#each items as item}
		{#if item.type === "group"}
			{const groupActive = $derived(
				item.name === tabData.currentTab ||
				item.tabs.includes(tabData.currentTab))}
			<li
				class={["item", vertical && "rounded-2", { active: groupActive }]}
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
				role={vertical || hrefForTab ? undefined : "presentation"}
				data-tab={item.tab}
				class={[
					"item",
					vertical && "rounded-2",
					{
						activetab: vertical && tabData.currentTab === item.tab,
						active: !vertical && tabData.currentTab === item.tab
					}
				]}
				data-sveltekit-preload-data="false">
				<a
					class={[
						"block tab no-underline rounded-2",
						vertical ? "pl-4 py-2" : "horizontal-link",
						{ active: tabData.currentTab === item.tab }
					]}
					href={tabHref(item.tab)}
					role={hrefForTab ? undefined : "tab"}
					aria-selected={hrefForTab ? undefined : tabData.currentTab === item.tab}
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

	.horizontal {
		column-gap: var(--tab-gap, 1.625rem);
		row-gap: 0;
		background: linear-gradient(var(--accent2), var(--accent2)) 0 calc(100% - var(--tab-padding, 0px)) / 100% 1px no-repeat;
	}
	.horizontal.spaced { --tab-padding: 1.5rem; padding-bottom: var(--tab-padding); }
	.horizontal.justified { column-gap: 0; }
	.horizontal > .item {
		position: relative;
		display: flex;
		align-items: stretch;
	}
	.horizontal > .active.item::after {
		content: "";
		position: absolute;
		inset: auto 0 0;
		pointer-events: none;
		height: 3px;
		transform-origin: left;
		background: var(--tab-active, #c6abff);
	}
	.horizontal .item > .horizontal-link, .horizontal .item > .dropdown > .tab, .horizontal .group-trigger {
		width: 100%;
		padding: .85rem .2rem;
		font-weight: 550;
		color: var(--muted, #b6b3c1);
		background: transparent;
	}
	.horizontal > .active > .horizontal-link, .horizontal > .active > .dropdown > .tab, .horizontal .active .group-trigger {
		color: var(--tab-active, #c6abff);
	}
	.horizontal .item > .horizontal-link:hover, .horizontal .group-trigger:hover {
		background: transparent;
		color: var(--light-text);
	}
	.horizontal .tab > span { color: inherit; }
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
		color: var(--light-text);
		border: 0;
		--un-ring-color: hsla(var(--hue), 75%, 45%, 0.5);
	}

	/* stop long labels like "T-Shirts" from wrapping in justified navs */
	.tab {
		white-space: nowrap;
	}
	.vertical .tab {
		white-space: normal;
	}

	.vertical :not(.activetab) > .tab,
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
	.horizontal.pills {
		flex-wrap: nowrap;
		overflow-x: auto;
		scrollbar-width: none;
		gap: var(--pill-gap, 7px);
		background: transparent;
	}
	.horizontal.pills > .item { flex: none; }
	.horizontal.pills > .item::after { display: none; }
	.horizontal.pills > .item > .horizontal-link {
		display: grid;
		place-items: center;
		padding: 0 var(--pill-pad, 14px);
		min-height: 35px;
		font-size: 14px;
		color: var(--light-text);
		background: var(--accent);
	}
	.horizontal.pills > .item > .horizontal-link:hover { background: #2a2533; }
	.horizontal.pills > .active > .horizontal-link { background: #402d60; color: white; }
	@media (max-width: 767px) {
		ul.horizontal,ul.vertical {
			flex-wrap: nowrap;
			gap: 5px;
			overflow-x: auto;
			scrollbar-width: none;
			background: transparent;
		}
		ul.horizontal > .item { flex: 1 0 auto; width: auto; }
		ul.horizontal > .item::after { display: none; }
		ul.horizontal > .item > .horizontal-link {
			display: grid;
			place-items: center;
			min-height: 42px;
			padding: 0 6px;
			font-size: 13px;
			background: var(--accent);
			color: var(--light-text);
		}
		ul.horizontal.pills > .item > .horizontal-link { min-height: 40px; padding-inline: 13px; }
		ul.horizontal > .active > .horizontal-link, ul.vertical > .item.activetab { background: #402d60; color: white; }
	}
</style>
