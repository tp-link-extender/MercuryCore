<script lang="ts">
	import type { HTMLInputAttributes } from "svelte/elements"

	interface Props extends Pick<HTMLInputAttributes,
		"class" | "maxlength" | "name" | "oninput" | "onkeydown" | "onfocus" | "onblur" |
		"autocapitalize" | "spellcheck" | "enterkeyhint" | "role" | "aria-activedescendant" |
		"aria-autocomplete" | "aria-controls" | "aria-expanded" | "aria-keyshortcuts"
	> {
		element?: HTMLInputElement
		label: string
		type?: "search" | "text"
		value?: string
	}

	let {
		class: class_ = "bg-background h-10 pl-4 w-full",
		element = $bindable(),
		label,
		type = "search",
		value = $bindable(),
		...attributes
	}: Props = $props()
</script>

<input
	{...attributes}
	bind:this={element}
	bind:value
	{type}
	inputmode={type === "text" ? "search" : undefined}
	autocomplete="off"
	placeholder={label}
	aria-label={label}
	class={class_} />
