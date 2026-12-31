<script lang="ts">
	// A translated message, with the part inside its b tags shown in bold

	import type { ClassValue } from "svelte/elements"

	const { message, boldClass }: {
		message: string
		boldClass?: ClassValue
	} = $props()

	const parts = $derived(message.split(/<\/?b>/))
</script>

{#each parts as part, index}
	{#if index % 2}<b class={boldClass}>{part}</b>{:else}{part}{/if}
{/each}
