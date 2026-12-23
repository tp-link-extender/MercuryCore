<script lang="ts">
	import Footer from "#components/Footer.svelte"
	import Navbar from "#components/Navbar.svelte"
	import { page } from "$app/state"

	const { data, children } = $props()
	const isDownloadPage = $derived(page.route.id === "/(legal)/download")
</script>

{#if !isDownloadPage}
	<div id="bg" class="fixed w-full h-full pointer-events-none" aria-hidden="true"></div>
{/if}

<!--
	Data from the root layout must be passed into components, as it cannot be accessed directly.
-->
<Navbar {data} hideNavigation={isDownloadPage} />

<main class={["bg-transparent flex-1 z-1", isDownloadPage ? "grid" : "py-5vh <lg:pt-2.5vh"]}>
	{@render children()}
</main>

{#if !isDownloadPage}
	<Footer {data} />
{/if}

<style>
	#bg {
		background: linear-gradient(
			-20deg,
			#0c0521 50%,
			var(--mainaccent) 250%
		);
	}
</style>
