<script lang="ts" generics="T extends RemoteFormInput">
	import FormIssues from "#components/forms/FormIssues.svelte"
	import { m } from "#lib/paraglide/messages.js"
	import type { RemoteForm } from "$app/server"

	// Typed without a fixed output, so that forms returning nothing and forms returning a result both fit
	const { formData }: { formData: Omit<RemoteForm<T, unknown>, "for"> } =
		$props()

	const contentId = $props.id()
	let pending = $derived(formData.pending > 0)
</script>

<form {...formData} class="py-2">
	<label for={contentId} class="light-text py-2">{m.comment_post_comment()}</label>
	<fieldset class="flex gap-4 items-end">
		<textarea
			class="flex-1"
			{...formData.fields.content.as("text")}
			id={contentId}
			placeholder={m.comment_placeholder()}
			rows="4">
		</textarea>
		<button class="btn btn-secondary" disabled={pending}>
			{#if pending}
				{m.common_working()}
			{:else}
				<fa fa-message class="pr-2"></fa>
				{m.comment_comment()}
			{/if}
		</button>
	</fieldset>
	<FormIssues {formData} class="pb-4" />
</form>
