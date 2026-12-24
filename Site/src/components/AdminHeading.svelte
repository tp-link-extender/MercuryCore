<script lang="ts">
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

<div class="ctnr pb-6">
	<h1>{m.component_admin_heading({ title })}</h1>
	<a href="/admin" class="no-underline">
		<fa fa-caret-left></fa>
		{m.component_admin_back()}
	</a>
</div>
