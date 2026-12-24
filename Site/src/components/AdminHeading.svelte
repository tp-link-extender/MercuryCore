<script lang="ts">
	import Head from "#components/Head.svelte"

	const {
		siteName,
		title
	}: {
		siteName: string
		title: string
	} = $props()
</script>

<Head name={siteName} title="{title} - Admin" />

<div class="ctnr pb-6">
	<h1>{title} &ndash; Admin</h1>
	<a href="/admin" class="no-underline">
		<fa fa-caret-left></fa>
		Back to panel
	</a>
</div>
