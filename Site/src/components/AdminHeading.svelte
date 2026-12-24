<script lang="ts">
	import type { ClassValue } from "svelte/elements"
	import Head from "#components/Head.svelte"

	const {
		siteName,
		title,
		class: class_ = "max-w-280",
	}: {
		siteName: string
		title: string
		class?: ClassValue
	} = $props()
</script>

<Head name={siteName} title="{title} - Admin" />

<div class={["ctnr pb-6", class_]}>
	<h1>{title} &ndash; Admin</h1>
	<a href="/admin" class="no-underline">
		<fa fa-caret-left></fa>
		Back to panel
	</a>
</div>
