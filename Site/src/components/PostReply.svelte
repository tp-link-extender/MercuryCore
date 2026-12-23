<script lang="ts" generics="T extends RemoteFormInput">
	import { m } from "#lib/paraglide/messages.js"
	import { plainIssues } from "#lib/validate.ts"
	import type { RemoteForm } from "$app/server"

	// Typed without a fixed output, so that forms returning nothing and forms returning a result both fit
	const { formData }: { formData: Omit<RemoteForm<T, unknown>, "for"> } =
		$props()

	let issues = $derived(plainIssues(formData.fields.allIssues()))
	const contentId = $props.id()
	let pending = $derived(formData.pending > 0)
</script>

<form {...formData} class="py-2">
	<label for={contentId} class="light-text py-2">{m.comment_post_comment()}</label>
	<fieldset class="max-w-140 flex gap-4 items-end">
		<textarea
			{...formData.fields.content.as("text")}
			id={contentId}
			placeholder={m.comment_placeholder()}
			rows="4">
		</textarea>
		<button class="btn btn-secondary" disabled={pending}>
			{#if pending}
				{m.common_working()}
			{:else}
				{m.comment_comment()}
			{/if}
		</button>
	</fieldset>
	{#each issues as issue}
		<p class="pb-4 text-red-500">{issue.message}</p>
	{/each}
</form>
