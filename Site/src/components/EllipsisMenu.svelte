<script lang="ts">
	import type { Snippet } from "svelte"
	import type { ClassValue } from "svelte/elements"
	import Dropdown from "#components/Dropdown.svelte"
	import { m } from "#lib/paraglide/messages.js"

	const {
		children,
		class: class_ = "",
		pad = true,
		iconClass = "dropdown-ellipsis",
		label = m.common_more_options(),
	}: {
		children: Snippet
		class?: ClassValue
		pad?: boolean
		iconClass?: ClassValue
		label?: string
	} = $props()
</script>

<Dropdown class={class_} {pad}>
	{#snippet trigger({ expanded, toggle })}
		<button
			type="button"
			class="dropdown-trigger"
			aria-haspopup="menu"
			aria-expanded={expanded}
			aria-label={label}
			onclick={toggle}>
			<fa fa-ellipsis-h class={iconClass}></fa>
		</button>
	{/snippet}
	{@render children()}
</Dropdown>

<style>
	.dropdown-trigger {
		padding: 0;
		color: inherit;
		font-size: inherit;
		font-family: inherit;
		line-height: 1;
		cursor: pointer;
		background: transparent;
		border: none;
	}
</style>
