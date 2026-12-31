<script lang="ts" generics="T extends RemoteFormInput">
	import type { Snippet } from "svelte"
	import type { HTMLFormAttributes } from "svelte/elements"
	import { prefersReducedMotion } from "svelte/motion"
	import { fade, slide } from "svelte/transition"
	import { m } from "#lib/paraglide/messages.js"
	import {
		type ClientForm,
		failureOf,
		plainIssues,
		successOf,
	} from "#lib/validate.ts"

	const {
		working = m.common_working(),
		submit = m.common_submit(),
		cancel,
		changed = true,
		inline = false,
		nopad = false, // Don't pad the icon on the submit button
		// method = "post",
		formData,
		children,
		...rest
	}: {
		working?: string
		submit?: string
		cancel?: string
		changed?: boolean
		inline?: boolean
		nopad?: boolean // Don't pad the icon on the submit button
		// method?: HTMLFormAttributes["method"]
		formData: Omit<ClientForm<T>, "for">
		children: Snippet
	} & HTMLFormAttributes = $props()

	// A submit that the browser blocks, such as one with an empty required field, never reaches the server, so the result of the last submit would stay on screen after it
	let blocked = $state(false)
	const shownResult = $derived(blocked ? undefined : formData.result)
	let valid: string | undefined = $derived(successOf(shownResult))
	let failure: string | undefined = $derived(failureOf(shownResult))
	// Issues on a field are shown beside that field, so only the issues that belong to no field are listed below the form
	let issues = $derived(
		plainIssues(
			(formData.fields.allIssues() || []).filter(
				issue => issue.path.length === 0
			)
		)
	)
	let pending = $derived(formData.pending > 0)

	// invalid does not bubble, so it is caught in the capture phase
	const watchBlocked = (form: HTMLFormElement): (() => void) => {
		const block = (): void => {
			blocked = true
		}
		const unblock = (): void => {
			blocked = false
		}
		form.addEventListener("invalid", block, true)
		form.addEventListener("submit", unblock)
		return () => {
			form.removeEventListener("invalid", block, true)
			form.removeEventListener("submit", unblock)
		}
	}
</script>

<form {...formData} {...rest} {@attach watchBlocked}>
	<fieldset class={inline ? "input-group" : "pb-2 max-w-200"}>
		{@render children()}
		{#if cancel}
			{let duration = $derived(prefersReducedMotion.current ? 0 : 180)}
			<footer>
				{#if changed}
					<div class="flex pe-2.5" transition:slide={{ axis: "x", duration }}>
						<button class="btn btn-cancel btn-tertiary shrink-0" type="reset" disabled={pending} transition:fade={{ duration }}>
							{cancel}
						</button>
					</div>
				{/if}
				<button class="btn btn-primary" disabled={pending}>{pending ? working : submit}</button>
			</footer>
		{:else if submit}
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
