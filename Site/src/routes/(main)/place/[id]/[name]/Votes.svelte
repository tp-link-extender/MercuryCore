<script lang="ts">
	import { prefersReducedMotion } from "svelte/motion"
	import { formatNumber } from "#lib/i18n.ts"
	import { type Likeable, likePercentage, vote } from "#lib/like2.ts"
	import { m } from "#lib/paraglide/messages.js"
	import type { PageData } from "./$types"
	import { likePlaceForm } from "./like.remote"

	const { place }: { place: PageData["place"] } = $props()
	const like = $derived(likePlaceForm.for(place.id))
	let votes = $derived<Likeable & { dislikeCount: number; likeCount: number }>(place)
	const rated = $derived(votes.likeCount + votes.dislikeCount > 0)
	const percentage = $derived(rated ? likePercentage(votes.likeCount, votes.dislikeCount) : 0)

	function pulse(event: MouseEvent): void {
		if (!(event.currentTarget instanceof HTMLElement) || prefersReducedMotion.current) return
		event.currentTarget.animate([
			{ boxShadow: "0 0 0 1px #ac81ff00" },
			{ boxShadow: "0 0 0 1px #ac81ff", offset: .32 },
			{ boxShadow: "0 0 0 1px #ac81ff00" },
		], { duration: 390, easing: "ease-in-out" })
	}
</script>

<form class="votes" {...like.enhance(({ fields, submit }) =>
	vote(votes, fields.value().action, (voted = place) => (votes = voted), submit)
)}>
	<input {...like.fields.id.as("hidden", place.id)} />
	<input {...like.fields.privateTicket.as("hidden", place.privateTicket)} />
	<button {...like.fields.action.as("submit", votes.likes ? "unlike" : "like")}
		onclick={pulse} disabled={!!like.pending} aria-pressed={votes.likes}
		aria-label="{votes.likes ? m.comment_unlike() : m.comment_like()} · {m.place_like_count({ count: votes.likeCount })}">
		<fa fa-thumbs-up aria-hidden="true"></fa>{formatNumber(votes.likeCount)}
	</button>
	<div class="rating" aria-live="polite">
		{rated ? `${formatNumber(Math.floor(percentage))}%` : m.games_no_ratings()}
		<div class={{ rated }}><div style:width="{percentage}%"></div></div>
	</div>
	<button {...like.fields.action.as("submit", votes.dislikes ? "undislike" : "dislike")}
		onclick={pulse} disabled={!!like.pending} aria-pressed={votes.dislikes}
		aria-label="{votes.dislikes ? m.comment_undislike() : m.comment_dislike()} · {m.place_dislike_count({ count: votes.dislikeCount })}">
		<fa fa-thumbs-down aria-hidden="true"></fa>{formatNumber(votes.dislikeCount)}
	</button>
</form>

<style>
	.votes { flex-wrap: wrap; grid-column: 1/-1; display: flex; align-items: center; gap: .55em; font-size: .93em; }
	.votes button { display: inline-flex; align-items: center; justify-content: center; min-width: 4em; height: 2.45em; padding: 0 .5em; gap: .5em; background: var(--accent1); color: var(--idle); border: 0; border-radius: var(--rounding); cursor: pointer; font-weight: 600; transition: color 150ms ease-out, background-color 150ms ease-out; }
	.votes button:hover { background: #312940; }
	.votes button[aria-pressed=true] { background: #302241; color: #46d7a7; }
	.votes button:last-child[aria-pressed=true] { color: #ff7983; }
	.rating { display: grid; min-width: 3em; flex: 1; text-align: center; gap: 5px; font-size: .9em; font-weight: 600; }
	.rating > div { background: var(--accent2); height: 4px; border-radius: 4px; overflow: hidden; }
	.rating .rated { background: #ff6877; }
	.rating > div > div { background: #46d7a7; height: 100%; transition: width .25s ease; }
	@media (max-width: 630px) {
		.votes { justify-content: center; }
		.votes button { min-height: 44px; min-width: 3.5em; }
		.rating { min-width: clamp(3.3em,15vw,5.5em); max-width: 6em; }
	}
	@media (max-width: 355px) {
		.votes { gap: 4px; }
	}
</style>
