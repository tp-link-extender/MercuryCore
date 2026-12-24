<script lang="ts">
	import { onMount, type Snippet } from "svelte"

	const { children }: { children: Snippet } = $props()

	// Only becomes true in the browser, so the server renders as if there were no script
	let hydrated = $state(false)
	onMount(() => {
		hydrated = true
	})
</script>

<!-- the opposite of <noscript> -->

{#if hydrated}
	{@render children()}
{/if}
