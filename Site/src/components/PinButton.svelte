<script lang="ts">
	
	import { pinForm } from "#lib/commentActions.remote.ts"
import { m } from "#lib/paraglide/messages.js"

	const {
		id,
		pinned = false
	}: {
		id: string
		pinned?: boolean
	} = $props()

	const pinFormFor = $derived(pinForm.for(id))
</script>

<li class="rounded-2">
	<!-- pinned must not change on submit: the hidden input would update before the form is read, and send the opposite value -->
	<form {...pinFormFor} class="inline">
		<input
			{...pinFormFor.fields.set.as("hidden", pinned ? "false" : "true")} />
		<button
			class={[
				"btn pl-4 pr-2",
				pinned ? "text-red-500" : "text-green-500"
			]}>
			<fa fa-thumbtack class="pr-2"></fa>
			{pinned ? m.comment_unpin() : m.comment_pin()}
		</button>
	</form>
</li>
