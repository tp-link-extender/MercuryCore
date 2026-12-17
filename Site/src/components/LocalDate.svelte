<script lang="ts">
	import { onMount } from "svelte"
	import type { ClassValue } from "svelte/elements"
	import { formatLocalDate } from "#lib/formatLocalDate.ts"

	const {
		date,
		withTime = false,
		class: class_
	}: {
		date: Date | number | string
		withTime?: boolean
		class?: ClassValue
	} = $props()

	let mounted = $state(false)
	onMount(() => {
		mounted = true
	})
	const value = $derived(new Date(date))
	// Keep the initial text independent of the server's locale and time zone.
	const text = $derived(mounted
		? formatLocalDate(value, withTime)
		: withTime ? value.toLocaleString("en-GB", { timeZone: "UTC" }) : "")
</script>

<time datetime={value.toISOString()} class={class_}>{text}</time>
