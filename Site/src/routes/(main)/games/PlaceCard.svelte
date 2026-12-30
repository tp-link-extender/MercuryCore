<script lang="ts">
	import { prefersReducedMotion } from "svelte/motion"
	import { fade, fly } from "svelte/transition"
	import VersionBadge from "#components/VersionBadge.svelte"
	import { formatNumber } from "#lib/i18n.ts"
	import { m } from "#lib/paraglide/messages.js"
	import { encode } from "#lib/urlName.ts"
	import type { PageData } from "./$types"

	const {
		place,
		position = "tile",
	}: {
		place: PageData["places"][number]
		position?: "tile" | "centre" | "left" | "right"
	} = $props()

	const href = $derived(`/place/${place.id}/${encode(place.name)}`)
	const prefix = $derived(`[${place.clientVersion}] `)
	const title = $derived(place.name.startsWith(prefix) ? place.name.slice(prefix.length) || place.name : place.name)
	const side = $derived(position === "left" || position === "right")
	const duration = $derived(prefersReducedMotion.current || position === "tile" ? 0 : 340)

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

<a {href} class={[position, { side, cover: position !== "tile" }]} aria-label={side ? place.name : undefined}>
	<span class="art">
		{#key place.id}
			<img
				src="{href}/thumbnail/{place.thumbnail}"
				loading={position === "tile" ? "lazy" : "eager"}
				onerror={event => fallback(event.currentTarget)}
				alt=""
				in:fade={{ duration }}
				out:fade={{ delay: duration, duration: 0 }} />
		{/key}
		{#if !side}
			<span class="year"><VersionBadge version={place.clientVersion} discovery /></span>
		{/if}
	</span>
	{#key place.id}
		<span class="caption" in:fly={{ y: 4, duration }}>
			<strong>{title}</strong>
			<span class="creator">{place.owner ? m.games_creator({ username: place.owner }) : m.place_unknown_owner()}</span>
			<span class="meta">
				<span>
					<fa fa-thumbs-up aria-hidden="true"></fa>
					{place.rating == null ? m.games_no_ratings() : `${formatNumber(Math.floor(place.rating))}%`}
				</span>
				<span>
					<fa fa-user aria-hidden="true"></fa>
					<span class="sr-only">{m.place_now_playing()}</span>
					{formatNumber(place.playerCount)}
				</span>
			</span>
		</span>
	{/key}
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
		border-radius: 9px;
		aspect-ratio: 16 / 9;
	}
	img, .art::before, .cover .art::after {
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
		clip-path: inset(0 round 12px);
		align-items: flex-end;
		color: white;
		z-index: 3;
	}
	.cover .art { position: absolute; inset: 0; aspect-ratio: auto; }
	.cover .art::after { content: ""; background: linear-gradient(0deg, #08070efc, #08070ec9 24%, transparent 72%); }
	.cover .year { top: .8em; left: .8em; bottom: auto; }
	.cover .caption { position: relative; z-index: 2; width: 100%; padding: 1.05em; }
	.cover strong { font-size: clamp(16px, 2.5cqw, 26px); letter-spacing: -.03em; font-weight: 705; }
	.cover .creator { color: #e2dfe9; font-size: .96em; }
	.cover .meta { color: #eceaf1; }
	.cover:focus-visible { outline-offset: -3px; border-radius: 12px; }
	.side { clip-path: inset(0 var(--crop) round 12px); z-index: 1; }
	.side img { filter: brightness(.72); }
	.side .art::before { inset-inline: var(--crop); width: auto; }
	.side .art::after { background: linear-gradient(0deg, #08070ef5, #08070ebf 22%, transparent 57%); }
	.side .caption { position: absolute; width: 44%; bottom: 0; padding: .85em 1em; }
	.side strong { font-size: clamp(15px, 1.86cqw, 20px); line-height: 1.23; }
	.side .meta { gap: .65em; }
	.left { transform: translateX(calc(-1 * var(--shift))) rotateY(15deg) scale(.85); }
	.right { transform: translateX(var(--shift)) rotateY(-15deg) scale(.85); }
	.left .caption { left: var(--crop); }
	.right .caption { right: var(--crop); }
	.side:focus-visible .art::before { outline: 3px solid var(--link); outline-offset: -3px; border-radius: 12px; }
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
