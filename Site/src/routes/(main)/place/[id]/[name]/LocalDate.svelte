<script lang="ts">
	import { formatPlaceDate } from "./formatPlaceDate.ts"

	const { date }: { date: Date | number | string } = $props()

	// Filled in on the client, so the date is in the visitor's time zone rather than the server's. The server renders it empty.
	let text = $state("")
	$effect(() => {
		text = formatPlaceDate(date)
	})
</script>

<time datetime={new Date(date).toISOString()}>{text}</time>
