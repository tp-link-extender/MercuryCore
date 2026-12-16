<script lang="ts">
	import type { Snippet } from "svelte"
	import { untrack } from "svelte"
	import type { HTMLAttributes } from "svelte/elements"
	import {
		AccordionState,
		setAccordionContext,
	} from "#lib/ui/accordion.svelte.ts"

	const {
		children,
		id,
		multiple = false,
		disabled = false,
		...rest
	}: {
		children: Snippet
		multiple?: boolean
		disabled?: boolean
	} & Omit<HTMLAttributes<HTMLDivElement>, "children"> = $props()

	// Provide the accordion id when there is more than one accordion on the page, so that item trigger/content ids stay unique. Configuration is read once, as items register against it on mount.
	const accordion = untrack(
		() => new AccordionState({ disabled, id, multiple })
	)
	setAccordionContext(accordion)

	let rootEl = $state<HTMLElement | null>(null)

	$effect(() => {
		accordion.rootEl = rootEl
	})
</script>

<div bind:this={rootEl} {id} data-accordion-root="" {...rest}>
	{@render children()}
</div>
