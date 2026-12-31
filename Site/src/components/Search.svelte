<script lang="ts">
	import SearchInput from "#components/SearchInput.svelte"
	import User from "#components/User.svelte"
	import { m } from "#lib/paraglide/messages.js"
	import { searchSuggestions } from "#lib/search.remote.ts"
	import { searchCategoryLabels } from "#lib/searchCategories.ts"
	import type { UserSuggestion } from "#lib/server/db/search.ts"
	import { goto } from "$app/navigation"

	const { pages, username }: { pages: string[], username: string } = $props()
	const id = $props.id()
	const categories = $derived([
		["users", "fa-user-group"],
		["places", "fa-gamepad"],
		["assets", "fa-bag-shopping"],
		["library", "fa-book"],
		...(pages.includes("Groups") ? [["groups", "fa-people-group"]] : [])
	])

	let input = $state<HTMLInputElement>()
	let menu = $state<HTMLDivElement>()
	let submitPending: (() => void) | undefined
	let search = $state("")
	let focused = $state(false)
	let users = $state<UserSuggestion[]>([])
	let selected = $state<string>()
	const term = $derived(search.trim())
	const expanded = $derived(focused && !!term)
	const options = $derived([
		...users.map(user => ({ href: `/user/${encodeURIComponent(user.username)}`, user })),
		...categories.map(([key, icon]) => ({
			href: `/search?q=${encodeURIComponent(term)}&c=${key}`,
			icon,
			label: searchCategoryLabels[key]
		}))
	])
	// Keep a chosen category selected when suggestions arrive above it.
	const active = $derived(Math.max(0, options.findIndex(option => option.href === selected)))

	$effect(() => {
		const query = term
		users = []
		if (!expanded || !/^[a-z0-9_]{1,21}$/i.test(query)) return

		let cancelled = false
		let submitted = false
		let started = false
		async function lookup(): Promise<void> {
			started = true
			try {
				const matches = await searchSuggestions(query)
				if (!cancelled) users = matches
			} catch (error) {
				if (!cancelled) console.error(error)
			}
			if (cancelled) return
			submitPending = undefined
			if (submitted && !selected && expanded && term === query) choose(options[0].href)
		}
		const timer = setTimeout(lookup, 200)
		// Enter skips the debounce and shares a lookup that is already in flight.
		submitPending = () => {
			submitted = true
			clearTimeout(timer)
			if (!started) lookup()
		}
		return () => {
			cancelled = true
			submitPending = undefined
			clearTimeout(timer)
		}
	})

	$effect(() => {
		if (!menu || !options[active]) return
		const row = menu.children[active]
		if (!(row instanceof HTMLElement)) return
		const bottom = row.offsetTop + row.offsetHeight
		if (active === 0) menu.scrollTop = 0
		else if (row.offsetTop < menu.scrollTop) menu.scrollTop = row.offsetTop
		else if (bottom > menu.scrollTop + menu.clientHeight) menu.scrollTop = bottom - menu.clientHeight
	})

	function clear(): void {
		search = ""
		selected = undefined
		input?.focus()
	}

	function choose(href: string): void {
		input?.blur()
		goto(href)
	}

	function keydown(event: KeyboardEvent): void {
		if (event.isComposing) return
		if (event.key === "Escape") {
			event.preventDefault()
			clear()
			input?.blur()
			return
		}
		if (event.key === "Enter") {
			event.preventDefault()
			if (!expanded) return
			if (!selected && submitPending) submitPending()
			else choose(options[active].href)
			return
		}
		if (!expanded) return
		if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return
		event.preventDefault()
		const step = event.key === "ArrowDown" ? 1 : -1
		selected = options[(active + step + options.length) % options.length].href
	}
</script>

<svelte:window onkeydown={event => {
	if (!event.ctrlKey || event.key.toLowerCase() !== "k" || event.altKey || event.shiftKey) return
	event.preventDefault()
	input?.focus()
	input?.select()
}} />

<form action="/search" role="search" class="mx-auto min-w-0 px-2 pb-1">
	<div class="max-w-full sm:relative sm:w-52 md:w-100 lg:w-76 xl:w-130 2xl:(absolute left-1/2 top-2 -translate-x-1/2 w-30vw max-w-140)">
		<div class="field relative flex items-center">
			<fa fa-magnifying-glass class="absolute left-3 pointer-events-none" aria-hidden="true"></fa>
			<SearchInput
				bind:element={input}
				bind:value={search}
				type="text"
				name="q"
				role="combobox"
				aria-expanded={expanded}
				aria-autocomplete="list"
				aria-controls={id}
				aria-activedescendant={expanded ? `${id}-${active}` : undefined}
				aria-keyshortcuts="Control+k"
				autocapitalize="none"
				spellcheck={false}
				enterkeyhint="search"
				maxlength={100}
				onfocus={() => focused = true}
				onblur={() => {
					focused = false
					selected = undefined
				}}
				oninput={() => selected = undefined}
				onkeydown={keydown}
				class="w-full min-w-0"
				label={m.search_label()} />
			{#if search}
				<button type="button" aria-label={m.search_clear()}
					class="absolute right-0 size-10 grid place-items-center"
					onmousedown={event => event.preventDefault()} onclick={clear}>
					<fa fa-xmark aria-hidden="true"></fa>
				</button>
			{:else}
				<kbd class="absolute right-2 pointer-events-none <lg:hidden" aria-hidden="true">{m.component_search_shortcut()}</kbd>
			{/if}
		</div>
		{#if expanded}
			<div bind:this={menu} {id} role="listbox" aria-label={m.search_label()} class="suggestions absolute z-20 overflow-y-auto overscroll-contain">
				{#each options as option, index (option.href)}
					<button type="button" role="option" id="{id}-{index}" tabindex="-1"
						class={["flex w-full items-center gap-3 px-3 text-left", { person: "user" in option }]}
						aria-selected={index === active}
						onmousedown={event => event.preventDefault()}
						onpointermove={event => {
							if (event.pointerType === "mouse") selected = option.href
						}}
						onclick={() => choose(option.href)}>
						{#if "user" in option}
							{const person = $derived(option.user)}
							<div class="shrink-0" aria-hidden="true">
								<User user={person} image size="2.5rem" bg="accent1" />
							</div>
							<span class="flex flex-col min-w-0">
								<strong class="truncate">{person.username}</strong>
								{#if person.username === username}
									<small>{m.search_you()}</small>
								{:else if person.friend}
									<small>{m.search_friend()}</small>
								{/if}
							</span>
						{:else}
							<fa class={option.icon} aria-hidden="true"></fa>
							<span class="flex items-baseline gap-1 min-w-0 whitespace-nowrap">
								{m.search_label()} <strong class="truncate">{term}</strong> {m.search_in({ name: option.label })}
							</span>
						{/if}
						{#if index === active}
							<kbd class="ml-auto <lg:hidden" aria-hidden="true">{m.search_enter()}</kbd>
						{/if}
					</button>
				{/each}
			</div>
		{/if}
	</div>
</form>

<style>
	.field, .suggestions fa { color: #b6b3c1; }
	.field button {
		background: transparent;
		border: 0;
		color: inherit;
		cursor: pointer;
	}
	.field button:hover { color: var(--light-text); }
	.field :global(input::placeholder) { color: #b7b4c3; }
	.field :global(input) {
		background: var(--background);
		height: 2.5rem;
		padding: 0 2.5rem 0 2.25rem;
		border-radius: var(--rounding);
		font-size: 1rem;
	}
	.field :global(input:focus) {
		border-color: #9560ee;
		box-shadow: 0 0 0 2px #7c40ec35;
	}
	kbd {
		background: var(--accent1);
		color: #d4d0df;
		border: 1px solid #45434c;
		border-radius: var(--rounding-sm);
		padding: 1px 6px;
		font: 560 11px/18px Inter, sans-serif;
		word-spacing: 2px;
		white-space: nowrap;
	}
	.suggestions {
		inset: 3.625rem 0.5rem auto;
		max-height: calc(100dvh - 4.25rem - var(--bottom-nav-height, 0px));
		padding: 6px;
		border-radius: var(--rounding-md);
		border: 1px solid #403e47;
		background: #1d1c21;
		box-shadow: 0 12px 28px #0008;
	}
	.suggestions button {
		background: transparent;
		color: #cac7d2;
		border: 0;
		border-radius: var(--rounding);
		font-size: 0.9375rem;
		line-height: 1.4;
		font-weight: 450;
		min-height: 45px;
		cursor: pointer;
	}
	.suggestions button[aria-selected="true"] { background: #282331; color: #e5daf9; }
	.suggestions strong { font-weight: 630; color: var(--light-text); }
	.suggestions small { font-size: 0.75rem; }
	.suggestions fa { width: 1.125rem; text-align: center; }
	.suggestions kbd { background: hsl(var(--hue) 85 55); color: white; border-color: transparent; }
	.suggestions .person { min-height: 58px; }
	.person :global(.pfp img) { clip-path: circle(50%); }
	.person + button:not(.person) {
		position: relative;
		margin-top: 11px;
	}
	.person + button:not(.person)::before {
		content: "";
		position: absolute;
		inset: -6px 6px auto;
		border-top: 1px solid #3b3942;
	}
	@media (min-width: 640px) {
		.suggestions {
			inset: calc(100% + 7px) auto auto 50%;
			transform: translateX(-50%);
			width: max(100%, 326px);
		}
	}
	@media (min-width: 1024px) {
		.field :global(input), .suggestions button { font-size: 0.875rem; }
		.field :global(input:placeholder-shown) { padding-right: 4.25rem; }
	}
</style>
