<script lang="ts">
	import { headshotUrl } from "#lib/headshots.ts"
	import { tick, untrack } from "svelte"
	import { tooltip } from "#lib/ui/tooltip.ts"

	const {
		name, label, help, username = "", options = [], search, compact = false,
	}: {
		name: string
		label: string
		help: string
		username?: string
		options?: string[]
		search?: (query: string) => PromiseLike<string[]>
		compact?: boolean
	} = $props()
	const id = $props.id()
	let value = $state(untrack(() => username))
	let editing = $state(false)
	let open = $state(false)
	let active = $state(-1)
	const query = $derived(editing ? value.trim().toLowerCase() : "")
	let results = $state<string[]>([])
	const matches = $derived(search ? results : options.filter(option => option.toLowerCase().includes(query)))
	const expanded = $derived(open && matches.length > 0)

	$effect(() => {
		const lookup = search
		if (!lookup || !open) return
		const term = query
		let cancelled = false
		results = []
		const timer = setTimeout(async () => {
			try {
				const users = await lookup(term)
				if (!cancelled) results = users
			} catch (error) {
				console.error(error)
			}
		}, term ? 200 : 0)
		return () => {
			cancelled = true
			clearTimeout(timer)
		}
	})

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
		if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return
		event.preventDefault()
		open = true
		if (!matches.length) return
		active = event.key === "ArrowDown"
			? (active + 1) % matches.length
			: active <= 0 ? matches.length - 1 : active - 1
		await tick()
		document.querySelector(`#${CSS.escape(id)}-${active}`)?.scrollIntoView({ block: "nearest" })
	}
</script>

<div class={["relative min-w-0", compact && "flex-1 sm:w-60 sm:flex-none"]}>
	<input type="text" {name} id={name} bind:value role="combobox"
		aria-label={label} placeholder={label} {@attach tooltip} data-tooltip={help}
		aria-autocomplete="list" aria-expanded={expanded} aria-controls={id}
		aria-activedescendant={expanded && active >= 0 ? `${id}-${active}` : undefined}
		required maxlength="64" autocomplete="off" spellcheck={false}
		class={{ "has-options": search || options.length > 0 }}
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
		<div {id} role="listbox" aria-label={label} data-select-content=""
			class="absolute inset-x-0 top-full z-20 translate-y-1.5 overflow-y-auto overscroll-contain">
			{#each matches as option, index (option)}
				<button type="button" role="option" id="{id}-{index}" tabindex="-1"
					class="flex items-center gap-2.5 rounded bg-transparent px-2 py-1.5 text-sm light-text cursor-pointer"
					aria-selected={active === index} data-highlighted={active === index || undefined}
					onmousedown={event => event.preventDefault()}
					onclick={() => choose(option)}>
					<img class="w-8 h-8 rounded-full bg-a2 shrink-0" src={headshotUrl(option)} alt="" loading="lazy" />
					<span class="truncate">{option}</span>
				</button>
			{/each}
		</div>
	{/if}
</div>

<style>
	input.has-options {
		background-image: url(/select.svg);
		background-repeat: no-repeat;
		background-position: right 0.75rem center;
		background-size: 1rem 0.75rem;
		padding-right: 2.5rem;
	}
</style>
