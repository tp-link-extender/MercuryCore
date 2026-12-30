<script lang="ts">
	import { formatNumber } from "#lib/i18n.ts"
	import { m } from "#lib/paraglide/messages.js"
	import type { PageData } from "./$types"
	import PlaceCard from "./PlaceCard.svelte"

	const { games, first }: { games: PageData["featured"]; first: boolean } = $props()
	const title = $derived(m.games_featured())
	let selected = $state<number>()
	const index = $derived(selected ?? games.reduce(
		(best, game, i) => game.playerCount > games[best].playerCount ? i : best, 0
	))
	let outgoing = $state<number>()
	const previous = $derived((index + games.length - 1) % games.length)
	const next = $derived((index + 1) % games.length)

	function show(target: number): void {
		outgoing = index
		selected = target
	}
</script>

<section class={{ first }} aria-label={title}>
	<h2><img src="/assets/icon" alt="" />{title}</h2>
	{#if games.length > 1}
		<span class="sr-only" aria-live="polite" aria-atomic="true">
			{m.games_feature_position({
				name: games[index].name,
				position: formatNumber(index + 1),
				total: formatNumber(games.length)
			})}
		</span>
	{/if}
	<div class="covers" data-count={games.length}>
		{#each games as place, i (place.id)}
			{#if i === index || i === previous || i === next}
				<PlaceCard
					{place}
					position={i === index ? "centre" : i === next ? "right" : "left"}
					outgoing={i === outgoing} />
			{/if}
		{/each}
		{#if games.length > 2}
			<button class="previous" aria-label={m.home_previous({ section: title })} onclick={() => show(previous)}>
				<fa fa-chevron-left aria-hidden="true"></fa>
			</button>
		{/if}
		{#if games.length > 1}
			<button class="next" aria-label={m.home_next({ section: title })} onclick={() => show(next)}>
				<fa fa-chevron-right aria-hidden="true"></fa>
			</button>
		{/if}
	</div>
</section>

<style>
	section {
		grid-column: 1 / -1;
		grid-row: 2;
		padding-block: .6em;
		container-type: inline-size;
	}
	section.first { grid-row: 1; padding-top: 0; }
	h2 {
		display: flex;
		align-items: center;
		gap: .46em;
		font-size: 1.3em;
		font-weight: 680;
		letter-spacing: -.023em;
		padding-bottom: .72em;
	}
	h2 img { width: 1.18em; height: 1.18em; filter: brightness(0) invert(1); }
	.covers {
		--face: 55%;
		--start: 22.5%;
		--shift: 55.27%;
		--crop: 10.42%;
		--ratio: 1.86;
		position: relative;
		perspective: 80em;
		isolation: isolate;
		overflow: clip;
		overflow-clip-margin: 4px;
	}
	.covers::before { content: ""; display: block; width: var(--face); aspect-ratio: var(--ratio); }
	.covers[data-count="1"] { --face: 72%; --start: 14%; }
	.covers[data-count="2"] { --face: 65%; --start: 5%; --shift: 58.3%; --crop: 16.52%; }
	button {
		position: absolute;
		top: 50%;
		transform: translateY(-50%);
		z-index: 4;
		display: grid;
		place-items: center;
		width: 44px;
		height: 44px;
		padding: 0;
		border: 0;
		background: transparent;
		color: white;
		cursor: pointer;
	}
	.previous { left: max(0px, 2% - 5px); }
	.next { right: max(0px, 2% - 5px); }
	[data-count="2"] .next { right: 6.5%; }
	button fa {
		display: grid;
		place-items: center;
		width: 34px;
		height: 34px;
		border-radius: 50%;
		border: 1px solid #ffffff26;
		background: #101018cc;
		font-size: 12px;
	}
	button:hover fa { background: #6c2bee; }
	button:focus-visible { outline: 2px solid var(--link); border-radius: 50%; }
	@media (max-width: 700px) {
		.covers { --ratio: 1.66; }
	}
	@media (max-width: 560px) {
		.covers { --face: 70%; --start: 15%; --shift: 43.43%; --crop: 18.91%; --ratio: 1.47; }
		.covers[data-count="1"] { --face: 100%; --start: 0%; --ratio: 1.9; }
		button fa { width: 29px; height: 29px; }
	}
</style>
