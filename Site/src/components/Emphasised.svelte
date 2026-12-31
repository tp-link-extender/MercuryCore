<script lang="ts">
	// A translated message, with the part inside its b tags shown in bold

	import type { ClassValue } from "svelte/elements"

	const { message, boldClass }: {
		message: string
		boldClass?: ClassValue
	} = $props()

	const [before, bold, after] = $derived(message.split(/<\/?b>/))
</script>

{before}<b class={boldClass}>{bold}</b>{after}
