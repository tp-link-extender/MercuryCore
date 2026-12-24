<script lang="ts">
	import { onMount } from "svelte"
	import type { ClassValue } from "svelte/elements"
	import { formatDate, formatDateTime } from "#lib/i18n.ts"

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
	// The server's time zone isn't the visitor's, so it renders times in UTC and leaves dates until mounted
	const text = $derived.by(() => {
		if (withTime)
			return formatDateTime(value, undefined, mounted ? undefined : "UTC")
		return mounted ? formatDate(value) : ""
	})
</script>

<time datetime={value.toISOString()} class={class_}>{text}</time>
