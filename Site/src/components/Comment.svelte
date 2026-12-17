<script lang="ts" module>
	export interface UserType {
		permissionLevel: number
		status: "Playing" | "Online" | "Offline"
		username: string
	}
</script>

<script lang="ts">
	import CommentMain from "#components/CommentMain.svelte"
	import User from "#components/User.svelte"
	import { slide } from "svelte/transition"
	import fade from "#lib/fade.ts"
	import type { Comment } from "#lib/comment.ts"
	import { m } from "#lib/paraglide/messages.js"
	import type { LikeForm } from "#lib/like2.ts"

	// Some have to be bindable to allow them to keep state, either on element/component destroy or on page change
	let {
		likeForm,
		comment,
		depth = 0,
		num,
		// postAuthorName,
		commentsCollapsed = $bindable(),
		replyingTo = $bindable(),
		user
	}: {
		likeForm: LikeForm
		comment: Comment
		depth?: number
		num: number
		// postAuthorName: string
		commentsCollapsed: { [id: string]: boolean }
		replyingTo: string
		user: UserType
	} = $props()

	const collapse = (id: string) => () => {
		commentsCollapsed[id] = !commentsCollapsed[id]
	}
</script>

{#if comment && comment.author}
	<div class="pt-4 flex" in:fade|global={{ num }}>
		<span class="flex flex-col pt-2">
			<User user={comment.author} thin size="1.5rem" />
			<button
				onclick={collapse(comment.id)}
				aria-label={m.comment_collapse_reply()}
				class="collapseBar {comment.pinned
					? 'bg-green-500'
					: 'bg-a2'} p-0 border-0 h-full mt-4 cursor-pointer">
			</button>
		</span>

		{#if commentsCollapsed?.[comment.id]}
			<!-- delay transition in -->
			<button
				in:fade={{ delay: 350, duration: 150 }}
				onclick={collapse(comment.id)}
				aria-label={m.comment_expand_reply()}
				class="expandBar justify-center pl-4 text-sm cursor-pointer text-left max-h-10 overflow-hidden">
				<span class="grey-text">
					{comment.author.username}
					<!-- {#if reply.author.username === postAuthorName}
							<fa
								class={[
									assetSlug ? "fa-hammer" : "fa-microphone",
									"pl-1"
								]}>
							</fa>
						{/if} -->
				</span>
				- {comment.content[0].text}
			</button>
		{:else}
			<div transition:slide class="min-w-full pe-10">
				<CommentMain
					{likeForm}
					{comment}
					{depth}
					bind:commentsCollapsed
					bind:replyingTo
					{user} />
			</div>
		{/if}
	</div>
{/if}

<style>
	.collapseBar,
	.expandBar {
		transition: all 0.2s ease-out;
	}

	.collapseBar {
		border-left: 9px solid var(--background);
		border-right: 13px solid var(--background);
		&:hover {
			background: var(--grey-text);
		}
	}

	.expandBar {
		border: none;
		background: none;
		color: var(--accent3);
		&:hover {
			color: var(--grey-text);
		}
	}
</style>
