<script lang="ts">
	import type { ClassValue } from "svelte/elements"
	import { type LikeForm, type Scored, vote } from "#lib/like2.ts"
	import { m } from "#lib/paraglide/messages.js"

	const {
		comment,
		likeForm,
		small = false,
		class: class_ = ""
	}: {
		comment: Scored & { id: string }
		likeForm: Omit<LikeForm, "for">
		small?: boolean
		class?: ClassValue
	} = $props()

	let smallClass = $derived(small ? "size-6 p-0" : "p-1")
	// Overridden while a vote is being saved, and set again when the comment is refreshed
	let shown = $derived(comment)
</script>

<form
	{...likeForm.enhance(({ fields, submit }) =>
		vote(
			shown,
			fields.value().action,
			(voted = comment) => (shown = voted),
			submit
		)
	)}
	class={class_}>
	<input {...likeForm.fields.id.as("hidden", comment.id)} />
	<span class={{ "flex flex-col": !small }}>
		<button
			{...likeForm.fields.action.as(
				"submit",
				shown.likes ? "unlike" : "like"
			)}
			aria-label={shown.likes ? m.comment_unlike() : m.comment_like()}
			class={["btn", smallClass]}>
			<fa
				fa-thumbs-up
				class={[
					"transition",
					{ "text-lg": !small },
					shown.likes
						? "text-emerald-600 hover:text-emerald-300"
						: "text-neutral-600 hover:text-neutral-400"
				]}>
			</fa>
		</button>
		<span
			class={[
				"text-center",
				small ? "px-1" : "py-2",
				{
					"text-emerald-600 font-bold": shown.likes,
					"text-red-500 font-bold": shown.dislikes
				}
			]}>
			{shown.score}
		</span>
		<button
			{...likeForm.fields.action.as(
				"submit",
				shown.dislikes ? "undislike" : "dislike"
			)}
			aria-label={shown.dislikes ? m.comment_undislike() : m.comment_dislike()}
			class={["btn", smallClass]}>
			<fa
				fa-thumbs-down
				class={[
					"transition",
					{ "text-lg": !small },
					shown.dislikes
						? "text-red-500 hover:text-red-300"
						: "text-neutral-600 hover:text-neutral-400"
				]}>
			</fa>
		</button>
	</span>
</form>
