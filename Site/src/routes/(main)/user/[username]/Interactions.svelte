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
	import { m } from "#lib/paraglide/messages.js"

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

<div class="interactions flex flex-wrap justify-end gap-2">
	<form
		{...friendForm}
		in:fade
		class="flex gap-2">
		<button
			class={[
				"btn",
				data.friends || (data.outgoingRequest && !data.incomingRequest)
					? "btn-red-tertiary"
					: "btn-primary"
			]}>
			{#if data.friends}
				{m.account_unfriend()}
			{:else if data.incomingRequest}
				{m.account_accept_request()}
			{:else if data.outgoingRequest}
				{m.account_cancel_request()}
			{:else}
				<fa fa-user-plus class="pr-2"></fa>{m.account_send_friend_request()}
			{/if}
		</button>
	</form>
	{#if data.incomingRequest}
		<form {...declineForm.for(data.username)} in:fade class="flex gap-2">
			<button class="btn btn-red-secondary">{m.account_decline_request()}</button>
		</form>
	{/if}
	<form {...followFormFor} in:fade class="flex gap-2">
		<button
			class={["btn h-full", data.following ? "btn-red-tertiary" : "btn-secondary"]}>
			{#if data.following}
				{m.account_unfollow()}
			{:else}
				{m.account_follow()}
			{/if}
		</button>
	</form>
	<FormIssues formData={friendForm} class="w-full text-end" />
	<FormIssues formData={followFormFor} class="w-full text-end" />
</div>

<style>
	.interactions { flex: 1; }
	form { flex-grow: 1; }
	button { width: 100%; }
	@media (max-width: 640px) {
		button { padding-inline: 8px; font-size: 13px; }
	}
</style>
