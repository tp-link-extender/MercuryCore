<script lang="ts">
	import type { deleteForm } from "#lib/commentActions.remote.ts"
	import { m } from "#lib/paraglide/messages.js"

	const {
		formData,
		moderate = false
	}: {
		formData: ReturnType<typeof deleteForm.for>
		moderate?: boolean
	} = $props()
</script>

<li class="rounded-2">
	<form {...formData} class="inline">
		<input
			{...formData.fields.action.as(
				"hidden",
				moderate ? "remove" : "delete"
			)} />
		<button
			class={[
				"btn pl-4 pr-2",
				moderate ? "text-cyan-500" : "text-yellow-500"
			]}>
			<fa class="{moderate ? 'fa-gavel' : 'fa-trash'} pr-2"></fa>
			{moderate ? m.comment_remove() : m.comment_delete()}
		</button>
	</form>
</li>
