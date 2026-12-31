<script lang="ts">
	import BackLink from "#components/BackLink.svelte"
	import Head from "#components/Head.svelte"
	import { m } from "#lib/paraglide/messages.js"

	const {
		siteName,
		title
	}: {
		siteName: string
		title: string
	} = $props()
</script>

<Head name={siteName} title={m.component_admin_title({ title })} />

<div class="ctnr flex flex-col gap-2 pb-6">
	<BackLink href="/admin" label={m.component_admin_back()} />
	<h1>{m.component_admin_heading({ title })}</h1>
</div>
