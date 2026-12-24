<script lang="ts">
	import FormIssues from "#components/forms/FormIssues.svelte"
	import fade from "#lib/fade.ts"
	import {
		acceptForm,
		cancelForm,
		declineForm,
		followForm,
		requestForm,
		unfollowForm,
		unfriendForm,
	} from "#lib/interactions.remote.ts"

	const { data }: { data: import("./$types").PageData } = $props()

	const friendForm = $derived(
		(data.friends
			? unfriendForm
			: data.incomingRequest
				? acceptForm
				: data.outgoingRequest
					? cancelForm
					: requestForm
		).for(data.username)
	)
	const followFormFor = $derived(
		(data.following ? unfollowForm : followForm).for(data.username)
	)
</script>

<div class="flex flex-wrap justify-end gap-2">
	<form
		{...friendForm}
		in:fade
		class="flex gap-2">
		<button
			class={[
				"btn",
				data.friends || (data.outgoingRequest && !data.incomingRequest)
					? "btn-red-tertiary"
					: "btn-secondary"
			]}>
			{#if data.friends}
				Unfriend
			{:else if data.incomingRequest}
				Accept request
			{:else if data.outgoingRequest}
				Cancel request
			{:else}
				Send friend request
			{/if}
		</button>
	</form>
	{#if data.incomingRequest}
		<form {...declineForm.for(data.username)} in:fade class="flex gap-2">
			<button class="btn btn-red-secondary">Decline request</button>
		</form>
	{/if}
	<form {...followFormFor} in:fade class="flex gap-2">
		<button
			class="btn h-full {data.following
				? 'btn-red-tertiary'
				: 'btn-tertiary'}">
			{#if data.following}
				Unfollow
			{:else}
				Follow
			{/if}
		</button>
	</form>
	<FormIssues formData={friendForm} class="w-full text-end" />
	<FormIssues formData={followFormFor} class="w-full text-end" />
</div>
