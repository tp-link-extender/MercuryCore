<script lang="ts">
	import Breadcrumbs from "#components/Breadcrumbs.svelte"
	import Comment from "#components/Comment.svelte"
	import Head from "#components/Head.svelte"
	import PostReply from "#components/PostReply.svelte"
	import { replyForm } from "#lib/commentActions.remote.ts"
	import { m } from "#lib/paraglide/messages.js"
	import { likeForm } from "../../like.remote"
	import { getComment } from "./comment.remote"
	import ForumPost from "./ForumPost.svelte"
	import ForumReply from "./ForumReply.svelte"

	let replyingTo = $state("")
	let commentsCollapsed = $state({})

	const { data } = $props()
	let comment = $derived(getComment(data.commentId))

	let { user } = $derived(data)

	const formData = $derived(replyForm.for(data.commentId))

	const elide = (c: string) => (c.length > 50 ? `${c.slice(0, 50)}...` : c)

	function getBreadcrumb(c: Awaited<typeof comment>): [string, string][] {
		const { info, type } = c

		if (type[0] === "status") return [[m.social_status(), "/"]]
		if (!info) return []

		if (info.type === "asset")
			return [
				[m.nav_catalog(), "/catalog"],
				[m.social_asset(), `/catalog/${type[1]}/${info.slug}`]
			]

		const start: [string, string][] = [
			[m.nav_forum(), "/forum"],
			[
				info.category || m.social_category(),
				info.category
					? `/forum/${encodeURIComponent(info.category)}`
					: "/forum"
			]
		]

		if (type.length === 2) return start

		return [...start, [elide(info.post || m.social_post()), `/comment/${type[2]}`]]
	}
</script>

<Head name={data.siteName} title={m.comment_comment()} />

{#if true}
	{const c = $derived(await comment)}
	{const { comments, content, type, visibility } = $derived(c)}
	<!-- huge padding cuz otherwise the dropdown on the bottom comments arent visible lmfao -->
	<div class={["ctnr", { "pb-32": comments.length > 0 }]}>
		<Breadcrumbs path={getBreadcrumb(c)} final={elide(content[0].text)} />

		{#if visibility === "Deleted" || visibility === "Moderated"}
			<div class="pt-2 pb-6">
				<div class="alert alert-red" role="alert">
					<fa class="pr-4" fa-eye-slash></fa>
					<b>
						{visibility === "Deleted"
							? m.social_comment_deleted()
							: m.social_comment_removed()}
					</b>
					{#if type[0] === "forum" && type.length === 2}
						{m.social_comment_hidden_from_forum()}
					{/if}
				</div>
			</div>
		{/if}

		<!-- These are just different ways of displaying exactly the same information -->
		{#if type[0] === "forum"}
			{#if type.length === 2}
				<ForumPost comment={c} {likeForm} {user} />
			{:else}
				<ForumReply comment={c} {likeForm} {user} />
			{/if}
		{:else if type[0] === "status"}
			{#if type.length === 1}
				<ForumPost comment={c} {likeForm} {user} />
			{:else}
				<ForumReply comment={c} {likeForm} {user} />
			{/if}
		{/if}

		{#if visibility !== "Deleted" && visibility !== "Moderated"}
			<PostReply {formData} />
		{/if}

		{#if comments.length > 0}
			{#each comments as c, num (c.id)}
				<Comment
					{likeForm}
					comment={c}
					{num}
					bind:commentsCollapsed
					bind:replyingTo
					{user} />
			{/each}
		{:else}
			<h3 class="text-center pt-6">
				{m.social_no_comments()}
			</h3>
		{/if}
	</div>
{/if}
