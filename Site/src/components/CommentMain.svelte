<script lang="ts">
	import Comment, { type UserType } from "#components/Comment.svelte"
	import CommentActionsMenu from "#components/CommentActionsMenu.svelte"
	import type { Comment as CommentType } from "#lib/comment.ts"
	import { replyForm } from "#lib/commentActions.remote.ts"
	import { formatDateTime } from "#lib/i18n.ts"
	import type { LikeForm } from "#lib/like2.ts"
	import { m } from "#lib/paraglide/messages.js"
	import { plainIssues } from "#lib/validate.ts"
	import CommentLike from "./CommentLike.svelte"

	let {
		likeForm,
		comment,
		depth = 0,
		// postAuthorName,
		commentsCollapsed = $bindable(),
		replyingTo = $bindable(),
		user
	}: {
		likeForm: LikeForm
		comment: CommentType
		depth?: number
		// postAuthorName: string
		commentsCollapsed: { [id: string]: boolean }
		replyingTo: string
		user: UserType
	} = $props()

	const likeFormFor = $derived(likeForm.for(comment.id))
	const replyFormFor = $derived(replyForm.for(comment.id))

	let hidden = $derived(comment.visibility !== "Visible")
</script>

<div class="w-full">
	<div class="flex items-center pt-2">
		<a
			href="/user/{comment.author.username}"
			class={[
				"userlink light-text items-center no-underline flex flex-row font-bold pl-4",
				{
					// [assetSlug ? "text-yellow-500" : "text-blue-600"]:
					// 	reply.author.username === postAuthorName,
					// "light-text": reply.author.username !== postAuthorName,
					"opacity-33": hidden
				}
			]}>
			{comment.author.username}
			<!-- {#if reply.author.username === postAuthorName}
					<fa
						class="{assetSlug
							? 'fa-hammer'
							: 'fa-microphone'} pl-2">
					</fa>
				{/if} -->
		</a>
		<small class="light-text pl-6">
			{formatDateTime(comment.created)}
		</small>
	</div>
	<p
		class={[
			"py-2 m-0 break-all whitespace-pre-line",
			{ "opacity-33": hidden }
		]}>
		{comment.content[0].text}
	</p>
	{#if replyingTo !== comment.id}
		<CommentLike
			class={["inline pr-2", { "opacity-33": hidden }]}
			likeForm={likeFormFor}
			{comment}
			small />
		{#if !hidden}
			<a
				href="/comment/{comment.id}"
				onclick={e => {
					e.preventDefault()
					replyingTo = comment.id
				}}
				class="btn btn-sm p-0 px-1 text-neutral-5 hover:text-neutral-300">
				<fa fa-message class="pr-2"></fa>
				{m.comment_reply()}
			</a>
			<CommentActionsMenu {comment} {user} showLink />
		{/if}
	{:else}
		<div class="card reply bg-darker p-4 pt-2 max-w-3/4">
			<form
				{...replyFormFor.enhance(async ({ element, submit }): Promise<void> => {
					if (!(await submit()) || !element.isConnected) return
					element.reset()
					replyingTo = ""
				})}>
				<label for="reply-{comment.id}" class="light-text pb-2">
					{m.comment_post_reply()}
				</label>
				<fieldset class="flex flex-col gap-3" disabled={replyFormFor.pending > 0}>
					<textarea
						{...replyFormFor.fields.content.as("text")}
						id="reply-{comment.id}"
						placeholder={m.comment_placeholder()}
						rows="4">
					</textarea>
					{#each plainIssues(replyFormFor.fields.allIssues()) as issue}
						<p role="alert" class="text-red-500">{issue.message}</p>
					{/each}
					<div class="flex gap-3">
						<button class="btn btn-secondary">
							<fa fa-message class="pr-2"></fa>
							{m.comment_reply()}
						</button>
						<button
							type="button"
							onclick={() => {
								replyingTo = ""
							}}
							class="btn btn-tertiary grey-text">
							<fa fa-cancel class="pr-2"></fa>
							{m.comment_cancel()}
						</button>
					</div>
				</fieldset>
			</form>
		</div>
	{/if}
</div>

{#if depth > 8}
	<a href="/comment/{comment.id}" class="no-underline py-2">
		<fa fa-arrow-down class="pr-2"></fa>
		{m.comment_more()}
	</a>
{:else}
	{#each comment.comments as c, num (c.id)}
		<!-- Get READY for some RECURSION!!! -->
		<Comment
			comment={c}
			{likeForm}
			depth={depth + 1}
			{num}
			bind:commentsCollapsed
			bind:replyingTo
			{user} />
	{/each}
{/if}

<style>
	.reply {
		border-color: var(--accent2);
	}

	.userlink {
		transition: color 0.2s;
		&:hover {
			color: var(--grey-text) !important;
		}
	}
</style>
