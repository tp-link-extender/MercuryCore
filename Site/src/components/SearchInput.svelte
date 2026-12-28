<script lang="ts">
	import type { HTMLInputAttributes } from "svelte/elements"

	interface Props {
		class?: HTMLInputAttributes["class"]
		element?: HTMLInputElement
		label: string
		maxlength?: number
		name?: string
		oninput?: HTMLInputAttributes["oninput"]
		onkeydown?: HTMLInputAttributes["onkeydown"]
		type?: "search" | "text"
		value?: string
	}

	let {
		class: class_ = "bg-background h-10 pl-4 w-full",
		element = $bindable(),
		label,
		maxlength,
		name,
		oninput,
		onkeydown,
		type = "search",
		value = $bindable(),
	}: Props = $props()
</script>

<input
	bind:this={element}
	bind:value
	{maxlength}
	{name}
	{oninput}
	{onkeydown}
	{type}
	inputmode={type === "text" ? "search" : undefined}
	autocomplete="off"
	placeholder={label}
	aria-label={label}
	class={class_} />
