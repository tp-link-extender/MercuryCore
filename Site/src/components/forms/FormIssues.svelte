<script lang="ts">
	import type { ClassValue } from "svelte/elements"
	import { plainIssues } from "#lib/validate.ts"

	// Every issue of a form that isn't built with the Form component, such as a single button
	const {
		formData,
		class: class_ = "",
	}: {
		formData: {
			fields: { allIssues(): Parameters<typeof plainIssues>[0] }
		}
		class?: ClassValue
	} = $props()
</script>

{#each plainIssues(formData.fields.allIssues()) as issue}
	<p role="alert" class={["text-red-500", class_]}>{issue.message}</p>
{/each}
