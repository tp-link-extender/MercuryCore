<script lang="ts">
	import { tooltip } from "#lib/ui/tooltip.ts"
	import { tick, untrack } from "svelte"
	import { m } from "#lib/paraglide/messages.js"

	const { username, friends }: { username: string; friends: string[] } = $props()
	const id = $props.id()
	let value = $state(untrack(() => username))
	let editing = $state(false)
	let open = $state(false)
	let active = $state(-1)
	const query = $derived(editing ? value.trim().toLowerCase() : "")
	const matches = $derived(friends.filter(name => name.toLowerCase().includes(query)))
	const expanded = $derived(open && matches.length > 0)

	function close(): void {
		open = false
		active = -1
	}

	function choose(name: string): void {
		value = name
		editing = false
		close()
	}

	async function navigate(event: KeyboardEvent): Promise<void> {
		if (event.isComposing) return
		if (event.key === "Escape") {
			close()
			return
		}
		if (event.key === "Enter" && expanded && active >= 0) {
			event.preventDefault()
			choose(matches[active])
			return
		}
		if (matches.length === 0 || (event.key !== "ArrowDown" && event.key !== "ArrowUp")) return
		event.preventDefault()
		open = true
		active = event.key === "ArrowDown"
			? (active + 1) % matches.length
			: active <= 0 ? matches.length - 1 : active - 1
		await tick()
		document.querySelector(`#${CSS.escape(id)}-${active}`)?.scrollIntoView({ block: "nearest" })
	}
</script>

<div class="relative min-w-0 flex-1 sm:w-60 sm:flex-none">
	<input type="text" name="with" bind:value role="combobox"
		aria-label={m.trade_user()} placeholder={m.trade_user()} {@attach tooltip} data-tooltip={m.trade_choose()}
		aria-autocomplete="list" aria-expanded={expanded} aria-controls={id}
		aria-activedescendant={expanded && active >= 0 ? `${id}-${active}` : undefined}
		required maxlength="64" autocomplete="off" spellcheck={false}
		class:has-friends={friends.length > 0}
		onfocus={() => open = true}
		onclick={() => open = true}
		oninput={() => {
			editing = true
			active = -1
			open = true
		}}
		onblur={close}
		onkeydown={navigate} />
	{#if expanded}
		<div {id} role="listbox" aria-label={m.trade_user()} data-select-content=""
			class="absolute inset-x-0 top-full z-20 translate-y-1.5 overflow-y-auto overscroll-contain">
			{#each matches as friend, index (friend)}
				<button type="button" role="option" id="{id}-{index}" tabindex="-1"
					class="flex items-center gap-2.5 rounded bg-transparent px-2 py-1.5 text-sm light-text cursor-pointer"
					aria-selected={active === index} data-highlighted={active === index || undefined}
					onmousedown={event => event.preventDefault()}
					onclick={() => choose(friend)}>
					<img class="w-8 h-8 rounded-full bg-a2 shrink-0" src="/api/avatar/{encodeURIComponent(friend)}" alt="" loading="lazy" />
					<span class="truncate">{friend}</span>
				</button>
			{/each}
		</div>
	{/if}
</div>

<style>
	input.has-friends {
		background-image: url(/select.svg);
		background-repeat: no-repeat;
		background-position: right 0.75rem center;
		background-size: 1rem 0.75rem;
		padding-right: 2.5rem;
	}
</style>
