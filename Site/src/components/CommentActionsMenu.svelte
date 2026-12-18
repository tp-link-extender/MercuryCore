<script lang="ts">
	import type { ClassValue } from "svelte/elements"
	import DeleteButton from "#components/DeleteButton.svelte"
	import EllipsisMenu from "#components/EllipsisMenu.svelte"
	import PinButton from "#components/PinButton.svelte"
	import ReportButton from "#components/ReportButton.svelte"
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
</script>

<EllipsisMenu {iconClass} {pad}>
	<ul class="p-2 rounded-3">
		{#if isOwn}
			<DeleteButton id={comment.id} />
		{:else}
			<ReportButton
				user={comment.author.username}
				url="/comment/{comment.id}" />
			{#if isModerator}
				<DeleteButton id={comment.id} moderate />
			{/if}
		{/if}
		{#if isModerator && canPin}
			<PinButton id={comment.id} pinned={comment.pinned} />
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
