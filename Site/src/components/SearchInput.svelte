<script lang="ts">
	import type { HTMLInputAttributes } from "svelte/elements"

	interface Props {
		element?: HTMLInputElement
		label: string
		name: string
		oninput?: HTMLInputAttributes["oninput"]
		onkeydown?: HTMLInputAttributes["onkeydown"]
		value?: string
	}

	let {
		element = $bindable(),
		label,
		name,
		oninput,
		onkeydown,
		value = $bindable(),
	}: Props = $props()
</script>

<input
	bind:this={element}
	bind:value
	{name}
	{oninput}
	{onkeydown}
	type="search"
	autocomplete="off"
	placeholder={label}
	aria-label={label}
	class="bg-background h-10 pl-4 w-full" />
