<script lang="ts">
	import type { ClassValue } from "svelte/elements"
	import DeleteButton from "#components/DeleteButton.svelte"
	import EllipsisMenu from "#components/EllipsisMenu.svelte"
	import FormIssues from "#components/forms/FormIssues.svelte"
	import PinButton from "#components/PinButton.svelte"
	import ReportButton from "#components/ReportButton.svelte"
	import { deleteForm, pinForm } from "#lib/commentActions.remote.ts"
	import { m } from "#lib/paraglide/messages.js"

	interface MenuComment {
		author: { username: string }
		id: string
		pinned: boolean
	}

	interface MenuUser {
		permissionLevel: number
		username: string
	}

	const {
		canPin = true,
		comment,
		iconClass = undefined,
		pad = undefined,
		showLink = false,
		user,
	}: {
		/** Extra per-page pin restrictions, on top of the moderator level check. */
		canPin?: boolean
		comment: MenuComment
		iconClass?: ClassValue
		pad?: boolean
		showLink?: boolean
		user: MenuUser
	} = $props()

	const isOwn = $derived(comment.author.username === user.username)
	const isModerator = $derived(user.permissionLevel >= 4)

	const deleteFormFor = $derived(deleteForm.for(comment.id))
	const pinFormFor = $derived(pinForm.for(comment.id))
</script>

<EllipsisMenu {iconClass} {pad}>
	<ul class="p-2 rounded-3">
		{#if isOwn}
			<DeleteButton formData={deleteFormFor} />
		{:else}
			<ReportButton
				user={comment.author.username}
				url="/comment/{comment.id}" />
			{#if isModerator}
				<DeleteButton formData={deleteFormFor} moderate />
			{/if}
		{/if}
		{#if isModerator && canPin}
			<PinButton formData={pinFormFor} pinned={comment.pinned} />
		{/if}
		{#if showLink}
			<li class="rounded-2">
				<a
					class="btn pl-3 px-2 text-neutral-5"
					href="/comment/{comment.id}">
					<fa fa-link class="pr-2"></fa>
					{m.comment_link()}
				</a>
			</li>
		{/if}
	</ul>
</EllipsisMenu>
<!-- Outside the menu, which closes when one of its buttons is pressed -->
<FormIssues formData={deleteFormFor} class="py-1" />
<FormIssues formData={pinFormFor} class="py-1" />
