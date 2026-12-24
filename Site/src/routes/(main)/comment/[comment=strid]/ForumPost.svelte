<script lang="ts">
	
	
	import CommentActionsMenu from "#components/CommentActionsMenu.svelte"
	import CommentLike from "#components/CommentLike.svelte"
import Time from "#components/Time.svelte"
	import User from "#components/User.svelte"
	import type { LikeForm } from "#lib/like2.ts"
	import type { getComment } from "./comment.remote"

	const {
		comment,
		likeForm,
		user
	}: {
		comment: Awaited<ReturnType<typeof getComment>>
		likeForm: Omit<LikeForm, "for">
		user: import("./$types").PageData["user"]
	} = $props()
</script>

<div
	class={[
		"post card bg-darker flex-row border-(1px solid)",
		{ "border-green-5!": comment.pinned }
	]}>
	<CommentLike class="bg-a p-1 rounded-l-1" {comment} {likeForm} />
	<div class="p-4 pl-6 no-underline w-full flex flex-col justify-center">
		<div class="flex pb-4">
			<div class="flex justify-between items-center w-full">
				<User user={comment.author} full />
				<i class="px-4">
					<Time date={comment.created} />
				</i>
			</div>
			<CommentActionsMenu
				{comment}
				{user}
				iconClass="dropdown-ellipsis py-2"
				pad={false}
				canPin={comment.type.length !== 1 ||
					comment.type[0] !== "status"} />
		</div>
		<p class="break-all whitespace-pre-line">
			{comment.content[0].text}
		</p>
	</div>
</div>

<style>
	.card {
		border-color: var(--accent2);
		transition: all 0.3s ease-out;
	}
</style>
