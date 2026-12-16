<script lang="ts" generics="T extends RemoteFormInput">
	import type { Snippet } from "svelte"
	import type { HTMLFormAttributes } from "svelte/elements"
	import {
		type ClientForm,
		failureOf,
		plainIssues,
		successOf,
	} from "#lib/validate.ts"

	const {
		working = "Working...",
		submit = "Submit",
		inline = false,
		nopad = false, // Don't pad the icon on the submit button
		// method = "post",
		formData,
		children,
		...rest
	}: {
		working?: string
		submit?: string
		inline?: boolean
		nopad?: boolean // Don't pad the icon on the submit button
		// method?: HTMLFormAttributes["method"]
		formData: Omit<ClientForm<T>, "for">
		children: Snippet
	} & HTMLFormAttributes = $props()

	let valid: string | undefined = $derived(successOf(formData.result))
	let failure: string | undefined = $derived(failureOf(formData.result))
	// Issues on a field are shown beside that field, so only the issues that belong to no field are listed below the form
	let issues = $derived(
		plainIssues(
			(formData.fields.allIssues() || []).filter(
				issue => issue.path.length === 0
			)
		)
	)
	let pending = $derived(formData.pending > 0)
</script>

<form {...formData} {...rest}>
	<fieldset class={inline ? "input-group" : "pb-2"}>
		{@render children()}
		{#if submit}
			<button
				class={["btn btn-primary h-full", { nopad }]}
				disabled={pending}>
				{@html /* ecks ess ess moment */ pending ? working : submit}
			</button>
		{/if}
	</fieldset>
</form>

{#if valid}
	<p class={["text-emerald-600", { "pb-0": inline }]}>
		{valid}
	</p>
{/if}
{#if failure}
	<p class={["text-red-500", { "pb-0": inline }]}>
		{failure}
	</p>
{/if}
{#each issues as issue}
	<p class={["text-red-500", { "pb-0": inline }]}>
		{issue.message}
	</p>
{/each}

<style>
	button:not(.nopad) {
		& :global(fa) {
			padding-right: 0.5rem;
		}
	}
</style>
