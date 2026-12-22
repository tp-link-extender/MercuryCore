<script lang="ts">
	import { interpolateLab } from "d3-interpolate"
	import type { Snippet } from "svelte"
	import type { ClassValue } from "svelte/elements"
	import { Tween } from "svelte/motion"
	import Dropdown from "#components/Dropdown.svelte"
	import { activeTab, type TabNavigation } from "#components/TabData.ts"
	import { goto } from "$app/navigation"
	import { page } from "$app/state"

	let {
		tabData = $bindable(),
		justify = false,
		vertical = false,
		sideIndicator = false,
		// keeps the selected tab in the URL, so reload, back and shared links show it. Off by default, so the tab is local state only
		syncUrl = false,
		compact = false,
		hrefForTab,
		tabSuffix,
		ariaLabel,
		class: class_ = ""
	}: {
		tabData: TabNavigation
		justify?: boolean
		vertical?: boolean
		sideIndicator?: boolean
		syncUrl?: boolean
		compact?: boolean
		hrefForTab?(tab: string): string
		tabSuffix?: Snippet<[string]>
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

	// Tabs belonging to a group are rendered inside a dropdown tab, which shows up in the position of the first tab of the group
	type NavItem =
		| { type: "tab", tab: string, icon?: string }
		| { type: "group", name: string, tabs: string[] }

	let items = $derived.by(() => {
		const out: NavItem[] = []
		const emitted = new Set<string>()
		for (const [index, tab] of tabData.tabs.entries()) {
			const group = (tabData.groups ?? []).find(
				g => g.name === tab || (g.tabs ?? []).includes(tab)
			)
			if (group) {
				if (!emitted.has(group.name)) {
					emitted.add(group.name)
					out.push({ name: group.name, tabs: group.tabs, type: "group" })
				}
				continue
			}
			out.push({ icon: tabData.icons?.[index], tab, type: "tab" })
		}
		return out
	})

	// the URL is the source of truth when syncing, so back, forward and shared links all show the tab they name
	$effect(() => {
		if (hrefForTab || !syncUrl) return
		tabData.currentTab = activeTab(tabData.tabs, page.url.searchParams.get(tabData.name))
	})

	const ariaCurrent = (tab: string): "page" | undefined =>
		hrefForTab && tabData.currentTab === tab ? "page" : undefined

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
		<span class="inline-flex items-center gap-2">
			{tab}
			{@render tabSuffix(tab)}
		</span>
	{:else}
		{tab}
	{/if}
{/snippet}

<ul
	class={[
		"flex flex-wrap list-none min-w-28 shrink-0",
		sideIndicator ? "side flex-col gap-3 pl-0" : vertical ? "vertical flex-col gap-2 <md:pl-4" : ["pl-0", !compact && "pb-6"],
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
				{#if sideIndicator || (hrefForTab && !tabData.tabs.includes(item.name))}
					<Dropdown class="w-full" align={sideIndicator ? "end" : "start"} pad={false} onOpen={openMenu}>
						{#snippet trigger({ expanded, toggle })}
							<button type="button" aria-expanded={expanded} onclick={toggle}
								class={["tab w-full rounded-2 py-1", !sideIndicator && "group-trigger px-3"]}>
								{item.name}
							</button>
						{/snippet}
						<ul class="p-2 rounded-2">
							{#each item.tabs as tab}
								<li>
									<a class={["tab block px-2 py-1 rounded-2 no-underline", { "font-bold accent-text": !sideIndicator && tabData.currentTab === tab }]}
										href={tabHref(tab)} aria-current={ariaCurrent(tab)}
										onclick={e => switchTab(tab, e)}>
										<span class={["block", sideIndicator ? "text-center" : "text-start"]}>{@render tabLabel(tab)}</span>
									</a>
								</li>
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
									<li>
										<a
											class={[
												"tab block px-2 py-1 no-underline rounded-2 text-start",
												{ "font-bold accent-text": tabData.currentTab === tab }
											]}
											href={tabHref(tab)}
											aria-current={ariaCurrent(tab)}
											onclick={e => {
												switchTab(tab, e)
												e.currentTarget?.blur()
											}}>
											{@render tabLabel(tab)}
										</a>
									</li>
								{/each}
							</ul>
						</div>
					</span>
				{/if}
			</li>
		{:else}
			<li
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
						<fa class="{item.icon} pr-2"></fa>
					{/if}
					{@render tabLabel(item.tab)}
				</a>
			</li>
		{/if}
	{/each}
</ul>

<style>
	.group-trigger {
		font: inherit;
		border-style: none;
		background: transparent;
		cursor: pointer;
	}
	.group-trigger[aria-expanded="true"] {
		background: hsla(var(--hue), 100%, 60%, 0.5);
	}
	.side > .item {
		border-bottom: none;
		border-right: 2px solid transparent;
		text-align: center;
		padding: 0.25rem;
	}
	.side > .item.active {
		border-right-color: white;
	}
	.side button {
		font: inherit;
		border-style: none;
	}
	.side button,
	.side .tab {
		background: transparent;
		cursor: pointer;
	}
	.side .item .tab:hover,
	.side button[aria-expanded="true"],
	.side ul .tab[aria-current="page"] {
		background: hsla(var(--hue), 100%, 60%, 0.5);
	}
	.side :global([data-closed] > [data-dropdown-content]) {
		transition: none;
	}
	.side :global([data-dropdown-content]) {
		left: 100%;
		right: auto;
		top: 50%;
		transform: translateY(-50%);
		padding: 0.75rem;
		filter: drop-shadow(0 4px 8px #0008);
	}
	.side ul {
		display: grid;
		gap: 0.25rem;
		background: var(--accent);
		border: 1px solid var(--accent2);
	}
	@media (max-width: 767px) {
		.side :global([data-dropdown-content]) {
			left: 50%;
			top: 100%;
			transform: translateX(-50%);
			padding-top: 0.25rem;
		}
	}

	ul:not(.side) > .active.item {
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
