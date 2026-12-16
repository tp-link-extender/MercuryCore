<script lang="ts">
	import type { ClassValue } from "svelte/elements"
	import { type LikeForm, likeFns, type Scored } from "#lib/like2.ts"

	let {
		comment = $bindable(),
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
</script>

<form
	{...likeForm.enhance(instance => {
		const { action } = instance.fields.value()
		if (typeof action === "string" && action in likeFns)
			likeFns[action](comment)
		comment = comment
		instance.submit()
	})}
	class={class_}>
	<input {...likeForm.fields.id.as("hidden", comment.id)} />
	<span class={{ "flex flex-col": !small }}>
		<button
			{...likeForm.fields.action.as(
				"submit",
				comment.likes ? "unlike" : "like"
			)}
			aria-label={comment.likes ? "Unlike" : "Like"}
			class={["btn", smallClass]}>
			<fa
				fa-thumbs-up
				class={[
					"transition",
					{ "text-lg": !small },
					comment.likes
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
					"text-emerald-600 font-bold": comment.likes,
					"text-red-500 font-bold": comment.dislikes
				}
			]}>
			{comment.score}
		</span>
		<button
			{...likeForm.fields.action.as(
				"submit",
				comment.dislikes ? "undislike" : "dislike"
			)}
			aria-label={comment.dislikes ? "Undislike" : "Dislike"}
			class={["btn", smallClass]}>
			<fa
				fa-thumbs-down
				class={[
					"transition",
					{ "text-lg": !small },
					comment.dislikes
						? "text-red-500 hover:text-red-300"
						: "text-neutral-600 hover:text-neutral-400"
				]}>
			</fa>
		</button>
	</span>
</form>
