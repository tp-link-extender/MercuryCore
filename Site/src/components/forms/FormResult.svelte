<script lang="ts">
	import { failureOf, successOf } from "#lib/validate.ts"

	// The result of a form that isn't the page's single form, shown where that form is rather than with the page's other forms
	const { result }: { result: unknown } = $props()
</script>

{#if successOf(result)}
	<p class="text-emerald-600">
		{successOf(result)}
	</p>
{/if}
{#if failureOf(result)}
	<p class="text-red-500">
		{failureOf(result)}
	</p>
{/if}
