<script lang="ts">
	import VersionBadge from "#components/VersionBadge.svelte"
	import { formatNumber } from "#lib/i18n.ts"
	import { m } from "#lib/paraglide/messages.js"
	import { placeTitle } from "#lib/placeTitle.ts"
	import { encode } from "#lib/urlName.ts"
	import type { PageData } from "./$types"

	const {
		place,
		position = "tile",
		outgoing = false,
	}: {
		place: PageData["places"][number]
		position?: "tile" | "centre" | "left" | "right"
		outgoing?: boolean
	} = $props()

	const href = $derived(`/place/${place.id}/${encode(place.name)}`)
	const title = $derived(placeTitle(place.name, place.clientVersion))
	const side = $derived(position === "left" || position === "right")

	function fallback(image: Element): void {
		if (!(image instanceof HTMLImageElement)) return
		if (image.dataset.fallback) {
			image.hidden = true
			return
		}
		image.dataset.fallback = "true"
		image.src = `/assets/place-thumbnail/${place.thumbnail}`
	}
</script>

<a {href} class={[position, { side, outgoing, cover: position !== "tile" }]} aria-label={side ? place.name : undefined}>
	<span class="art">
		<img
			src="{href}/thumbnail/{place.thumbnail}"
			loading={position === "tile" ? "lazy" : "eager"}
			onerror={event => fallback(event.currentTarget)}
			alt="" />
		{#if !side}
			<span class="year"><VersionBadge version={place.clientVersion} discovery /></span>
		{/if}
	</span>
	<span class="caption">
		{#if position === "centre"}
			<img class="icon" src="{href}/icon" alt="" onerror={event => event.currentTarget.setAttribute("hidden", "")} />
		{/if}
		<strong>{title}</strong>
		<span class="creator">{place.owner ? m.games_creator({ username: place.owner }) : m.place_unknown_owner()}</span>
		<span class="meta">
			<span>
				<fa fa-thumbs-up aria-hidden="true"></fa>
				{#if place.rating == null}
					<span aria-hidden="true">--%</span>
					<span class="sr-only">{m.games_no_ratings()}</span>
				{:else}
					{formatNumber(Math.floor(place.rating))}%
				{/if}
			</span>
			<span>
				<fa fa-user aria-hidden="true"></fa>
				<span class="sr-only">{m.place_now_playing()}</span>
				{formatNumber(place.playerCount)}
			</span>
		</span>
	</span>
</a>

<style>
	a, a:hover { color: var(--light-text); text-decoration: none; }
	a { display: flex; min-width: 0; }
	a:focus-visible { outline: 2px solid var(--link); outline-offset: 3px; }
	.tile { flex-direction: column; gap: .62em; }
	.tile:hover strong { color: var(--link); }
	.art {
		position: relative;
		display: block;
		overflow: hidden;
		background: var(--accent1);
		border-radius: var(--rounding-md);
		aspect-ratio: 16 / 9;
	}
	.art img, .art::before, .cover .art::after {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		object-fit: cover;
	}
	.art::before {
		content: "";
		z-index: 1;
		opacity: 0;
		background: radial-gradient(ellipse at center, transparent 42%, #0000001a 68%, #0000005c);
		transition: opacity .18s ease;
	}
	a:is(:hover, :focus-visible) .art::before { opacity: 1; }
	.year { position: absolute; bottom: .5em; left: .5em; z-index: 2; }
	strong, .creator { display: block; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
	strong { font-size: 1.04em; line-height: 1.34; font-weight: 660; letter-spacing: -.015em; }
	.creator, .meta { color: var(--muted); font-size: .93em; line-height: 1.35; }
	.creator { padding-top: .14em; }
	.meta { display: flex; flex-wrap: wrap; gap: .3em .98em; padding-top: .34em; font-variant-numeric: tabular-nums; }
	.meta > span { display: inline-flex; align-items: center; gap: .4em; white-space: nowrap; color: inherit; }
	.meta fa { font-size: .92em; }

	.cover {
		position: absolute;
		inset: 0 auto 0 var(--start);
		width: var(--face);
		clip-path: inset(0 round var(--rounding-lg));
		align-items: flex-end;
		color: white;
		z-index: 3;
	}
	.cover .art { position: absolute; inset: 0; aspect-ratio: auto; }
	.cover .art::after { content: ""; background: linear-gradient(0deg, #08070efc, #08070ec9 24%, transparent 72%); }
	.cover .year { top: .8em; left: .8em; bottom: auto; }
	.cover .caption { position: relative; z-index: 2; width: 100%; padding: 1.05em; }
	.caption:has(.icon:not([hidden])) {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr);
		column-gap: clamp(8px, 1.2cqw, 14px);
	}
	.icon {
		grid-row: 1 / 4;
		align-self: center;
		width: clamp(38px, 10cqw, 72px);
		aspect-ratio: 1;
		border-radius: 7%;
		background: var(--accent1);
		box-shadow: 0 0 0 1px #ffffff26;
	}
	.cover strong { font-size: clamp(16px, 2.5cqw, 26px); letter-spacing: -.03em; font-weight: 705; }
	.cover .creator { color: #e2dfe9; font-size: .96em; }
	.cover .meta { color: #eceaf1; }
	.cover:focus-visible { outline-offset: -3px; border-radius: var(--rounding-lg); }
	.side { clip-path: inset(0 var(--crop) round var(--rounding-lg)); z-index: 1; }
	.outgoing { z-index: 2; }
	.side img { filter: brightness(.72); }
	.side .art::before { inset-inline: var(--crop); width: auto; }
	.side .art::after { background: linear-gradient(0deg, #08070ef5, #08070ebf 22%, transparent 57%); }
	.side .caption { position: absolute; width: 44%; bottom: 0; padding: .85em 1em; }
	.side strong { font-size: clamp(15px, 1.86cqw, 20px); line-height: 1.23; }
	.side .meta { gap: .65em; }
	.left { transform: translateX(calc(-1 * var(--shift))) rotateY(15deg) scale(.85); }
	.right { transform: translateX(var(--shift)) rotateY(-15deg) scale(.85); }
	@media (prefers-reduced-motion: no-preference) {
		.cover {
			--ease: cubic-bezier(.22, .75, .24, 1);
			transition: transform .5s var(--ease), clip-path .5s var(--ease);
		}
		.cover img { transition: filter .36s ease; }
		@starting-style {
			.side { transform: scale(.85); }
		}
	}
	.left .caption { left: var(--crop); }
	.right .caption { right: var(--crop); }
	.side:focus-visible .art::before { outline: 3px solid var(--link); outline-offset: -3px; border-radius: var(--rounding-lg); }
	@media (max-width: 800px) {
		.side .meta { display: none; }
		.side .caption { padding: .72em .8em; }
		.meta { column-gap: .62em; }
	}
	@media (max-width: 560px) {
		.side .caption, .side .art::after { display: none; }
		.cover .caption { padding: .65em .8em; }
		.cover .art::after { background: linear-gradient(0deg, #08070efa, #08070ecf 34%, transparent 83%); }
		.cover .year { top: .55em; left: .55em; }
	}
	@media (prefers-reduced-motion: reduce) {
		.art::before { transition: none; }
	}
</style>
