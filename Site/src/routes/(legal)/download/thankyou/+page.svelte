<script lang="ts">
	import Head from "#components/Head.svelte"
	import { m } from "#lib/paraglide/messages.js"

	const { data } = $props()
</script>

<Head name={data.siteName} title={m.public_thankyou_title()} />

<h1 class="text-center">{m.public_thankyou_heading({ siteName: data.siteName })}</h1>

<div class="ctnr pt-12">
	<div class="light-text">
		<h2 class="text-base text-center">
			{m.public_thankyou_before_games()}
			<a href="/games" class="no-underline">{m.nav_games()}</a>
			{m.public_thankyou_after_games()}
			<a href="/register" class="no-underline">{m.public_thankyou_register_link()}</a>
		</h2>
	</div>
</div>
