<script lang="ts">
	
	import CommentActionsMenu from "#components/CommentActionsMenu.svelte"
	import CommentLike from "#components/CommentLike.svelte"
	import User from "#components/User.svelte"
import { formatDateTime } from "#lib/i18n.ts"
	import type { LikeForm } from "#lib/like2.ts"
	import { m } from "#lib/paraglide/messages.js"
	import type { getComment } from "./comment.remote"

	let {
		comment,
		likeForm,
		user
	}: {
		comment: Awaited<ReturnType<typeof getComment>>["comments"][number]
		likeForm: Omit<LikeForm, "for">
		user: import("./$types").PageData["user"]
	} = $props()
</script>

<a href="/comment/{comment.parentId}" class="no-underline">
	<fa fa-arrow-up class="pr-2"></fa>
	{m.social_parent_comment()}
</a>

<div
	class={[
		"py-4 no-underline w-full",
		{ "border-(solid 1px green-5)!": comment.pinned }
	]}>
	<div class="flex pb-4">
		<User user={comment.author} full />
		<i class="pl-4 self-center">
			{formatDateTime(comment.created)}
		</i>
	</div>
	<p class="break-all whitespace-pre-line">
		{comment.content[0].text}
	</p>

	<div class="flex gap-2">
		<CommentLike {comment} {likeForm} small />

		<CommentActionsMenu {comment} {user} />
	</div>
</div>
