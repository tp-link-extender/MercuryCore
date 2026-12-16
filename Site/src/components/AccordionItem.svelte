<script lang="ts">
	import type { Snippet } from "svelte"
	import { slide } from "svelte/transition"
	import NoScript from "#components/NoScript.svelte"
	import YesScript from "#components/YesScript.svelte"
	import { getAccordionContext } from "#lib/ui/accordion.svelte.ts"

	const {
		id,
		title,
		disabled = false,
		children,
	}: {
		id: string
		title: string
		disabled?: boolean
		children: Snippet
	} = $props()

	const accordion = getAccordionContext()

	const expanded = $derived(accordion.isExpanded(id))
	const itemDisabled = $derived(disabled || accordion.disabled)

	const safeId = $derived(id.replaceAll(/[^a-zA-Z0-9_-]/g, "-"))
	const prefix = (accordion.id ?? "accordion").replaceAll(
		/[^a-zA-Z0-9_-]/g,
		"-"
	)
	const triggerId = $derived(`${prefix}-${safeId}-trigger`)
	const contentId = $derived(`${prefix}-${safeId}-content`)

	const onKeydown = (e: KeyboardEvent): void => {
		if (accordion.focusTrigger(e.currentTarget, e.key)) e.preventDefault()
	}
</script>

<NoScript>
	<details
		name={accordion.id ? `accordion-${accordion.id}` : "accordion"}
		class="bg-darker rounded-2">
		<summary class="p-2 px-4 block">
			{title}
		</summary>
		{@render children()}
	</details>
</NoScript>
<YesScript>
	<div
		class="bg-darker rounded-2"
		data-accordion-item=""
		data-state={expanded ? "open" : "closed"}>
		<button
			id={triggerId}
			data-accordion-trigger=""
			aria-expanded={expanded}
			aria-controls={contentId}
			aria-disabled={itemDisabled}
			disabled={itemDisabled}
			data-value={id}
			data-state={expanded ? "open" : "closed"}
			onclick={() => accordion.toggle(id)}
			onkeydown={onKeydown}
			class="btn light-text p-2 px-4 w-full text-(left base)">
			{title}
		</button>

		{#if expanded}
			<div
				id={contentId}
				data-accordion-content=""
				role="region"
				aria-labelledby={triggerId}
				data-value={id}
				data-state="open"
				transition:slide>
				{@render children()}
			</div>
		{/if}
	</div>
</YesScript>
