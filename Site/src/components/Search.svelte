<script lang="ts">
	import { tooltip } from "#lib/ui/tooltip.ts"
	import SearchInput from "#components/SearchInput.svelte"
	import { m } from "#lib/paraglide/messages.js"
	import { browser } from "$app/env"
	import { goto } from "$app/navigation"

	const { pages }: { pages: string[] } = $props()

	let search = $state("")
	let searchFocus = $state(-1)
	$effect(() => {
		if (search === "") searchFocus = -1
	})

	let searchText = $state<string>(m.search_label())

	// only show after JS loads to allow for ctrl+k to be detected
	queueMicrotask(() => {
		if (browser) searchText = m.component_search_shortcut()
	})

	let searchInput = $state<HTMLInputElement>()

	const searchCategories = $derived.by((): [string, string][] => {
		const categories: [string, string][] = [
			[m.search_cat_users(), "users"],
			[m.search_cat_places(), "places"],
			[m.search_cat_assets(), "assets"]
		]
		if (pages.includes("Groups"))
			categories.push([m.search_cat_groups(), "groups"])
		return categories
	})

	const gotoSearch = (value: string) => {
		const query = search.trim()
		if (query) goto(`/search?q=${encodeURIComponent(query)}&c=${value}`)
	}

	function keydown(
		e: KeyboardEvent & {
			currentTarget: EventTarget & HTMLInputElement
		}
	) {
		switch (e.key) {
			case "Enter": {
				e.preventDefault()
				if (!search.trim()) return
				const category = searchCategories[Math.max(0, searchFocus)]
				if (category) gotoSearch(category[1])

				searchFocus = -1
				break
			}
			case "ArrowDown":
			case "ArrowUp": {
				e.preventDefault()

				searchFocus += e.key === "ArrowDown" ? 1 : -1
				if (searchFocus >= searchCategories.length) searchFocus = 0
				else if (searchFocus < 0)
					searchFocus = searchCategories.length - 1

				break
			}
			case "Escape":
				search = ""
		}
	}
</script>

<svelte:window
	onkeydown={e => {
		// the right way (actually works on different keyboard layouts, lookin at you {insert several docs sites})
		if (!e.ctrlKey || e.key !== "k") return
		e.preventDefault()
		searchInput?.focus()
	}} />

<form action="/search" role="search" class="mx-auto px-2 pb-1 min-w-0">
	<div
		class="max-w-full 2xl:(absolute left-1/2 top-2 -translate-x-1/2 w-30vw max-w-140) xl:w-130 lg:w-76 md:w-100 sm:w-52">
		<SearchInput
			bind:element={searchInput}
			bind:value={search}
			onkeydown={keydown}
			name="q"
			label={searchText} />
		<div
			id="results"
			class="bg-darker absolute p-2 rounded-3 min-w-25vw max-w-full -translate-x-1/2 transition-all duration-300 ease-in-out z-10">
			{#each searchCategories as [name, value], num}
				<button
					type="button"
					onclick={e => {
						e.preventDefault()
						gotoSearch(value)
					}}
					class={[
						"btn light-text block w-full py-2 text-start",
						{ pseudofocus: num === searchFocus }
					]}
					{@attach tooltip} data-tooltip={m.search_category_title({ name })}>
					{m.search_label()} <b class="break-all">{search}</b>
					{m.search_in({ name })}
				</button>
			{/each}
		</div>
	</div>
</form>

<style>
	#results {
		top: 3.375rem;
		left: 50%;
		outline: transparent;
		filter: drop-shadow(0 20px 13px rgba(255, 255, 255, 0.02))
			drop-shadow(0 8px 5px rgba(255, 255, 255, 0.05));
		border: 1px solid var(--accent);
		opacity: 0;
		visibility: hidden;

		& button:hover {
			background: var(--accent);
		}
	}

	:global(.pseudofocus) {
		color: var(--grey-text) !important;
		background: var(--accent);
	}

	/* not empty and focussed  */
	:global(input[type="search"]:not(:placeholder-shown):focus) ~ #results {
		opacity: 1;
		visibility: visible;
	}
</style>
