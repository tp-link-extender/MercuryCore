<script module lang="ts">
	import { createSubscriber } from "svelte/reactivity"

	// One timer is shared by every timestamp on the page, and only runs while any are shown
	const subscribe = createSubscriber(update => {
		const timer = setInterval(update, 30e3)
		return () => clearInterval(timer)
	})
</script>

<script lang="ts">
	import { tooltip } from "#lib/ui/tooltip.ts"
	import { onMount } from "svelte"
	import type { ClassValue } from "svelte/elements"
	import { formatDateTime, formatRelative } from "#lib/i18n.ts"

	const {
		date,
		class: class_
	}: {
		date: Date | number | string
		class?: ClassValue
	} = $props()

	const id = $props.id()

	let mounted = $state(false)
	onMount(() => {
		mounted = true
	})
	const value = $derived(new Date(date))
	// The server's time zone isn't the visitor's, so it gives the exact time in UTC until mounted
	const exact = $derived(
		formatDateTime(value, undefined, mounted ? undefined : "UTC")
	)
	const relative = (): string => {
		subscribe()
		return formatRelative(value, Date.now())
	}
</script>

<time datetime={value.toISOString()} aria-describedby={id} class={class_} {@attach tooltip}>
	{relative()}<span {id} popover="manual" role="tooltip" class="tooltip-content">{exact}</span>
</time>
