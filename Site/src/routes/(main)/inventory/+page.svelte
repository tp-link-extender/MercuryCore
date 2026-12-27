<script lang="ts">
	import Head from "#components/Head.svelte"
	import { m } from "#lib/paraglide/messages.js"
	import Inventory from "./Inventory.svelte"

	const { data } = $props()
</script>

<Head name={data.siteName} title={m.nav_inventory()} />

<div class="ctnr">
	<h1 class="pb-8">{m.nav_inventory()}</h1>
	<Inventory url={data.url} symbol={data.currencySymbol} />
</div>
