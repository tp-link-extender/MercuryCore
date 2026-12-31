<script lang="ts">
	// A recently played game. The latest is larger, and has a Play button

	import Play from "#components/Play.svelte"
	import Time from "#components/Time.svelte"
	import { m } from "#lib/paraglide/messages.js"
	import { encode } from "#lib/urlName.ts"
	import type { PageData } from "./$types"

	const { place, latest, data }: {
		place: PageData["places"][number]
		latest: boolean
		data: PageData
	} = $props()

	const url = $derived(`/place/${place.id}/${encode(place.name)}`)
</script>

<div class={["game", { latest }]}>
	<img src="{url}/icon?v={place.iconVersion}" alt="" loading={latest ? "eager" : "lazy"} />
	<a href={url}>
		{#if latest}
			<span><fa class="fa-clock" aria-hidden="true"></fa> {m.home_last_played()}</span>
		{/if}
		<strong>{place.name}</strong>
		{#if !latest}<small><Time date={place.lastPlayed} /></small>{/if}
	</a>
	{#if latest}<Play {data} {place} owner={data.latestOwner} variant="success" />{/if}
</div>

<style>
	.game {
		position: relative;
		isolation: isolate;
		display: flex;
		align-items: end;
		gap: 10px;
		padding: 16px;
		height: clamp(205px, 32cqi, 260px);
		width: 29%;
		border-radius: var(--rounding-lg);
		overflow: hidden;
		background: var(--panel);
	}
	.game img, .game::before, .game a::after { position: absolute; inset: 0; width: 100%; height: 100%; }
	.game img { z-index: -2; object-fit: cover; }
	.game::before { content: ""; z-index: -1; background: linear-gradient(0deg,#0b0912fa,transparent 88%); }
	.game a::after { content: ""; }
	.game a { text-decoration: none; display: grid; gap: 6px; min-width: 0; color: white; text-shadow: 0 1px 4px #000; }
	.game strong { display: -webkit-box; line-clamp: 2; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; overflow-wrap: anywhere; font-size: 17px; line-height: 1.2; }
	.game small { color: #e1dfe8; font-size: 13px; }
	.latest { width: 63%; padding: 21px; justify-content: space-between; }
	.latest:only-child { width: 100%; }
	.latest span { font-size: 14px; }
	.latest strong { font-size: 29px; letter-spacing: -.8px; }
	@media (min-width: 1024px) and (max-width: 1180px) {
		.latest { padding: 14px; }
		.latest strong { font-size: 24px; }
	}
	@media (max-width: 1023px) {
		.game { width: 46%; padding: 13px; height: 159px; }
		.game strong { font-size: 15px; }
		.game small, .latest span { font-size: 12px; }
		.latest { width: 79%; padding: 15px; }
		.latest strong { font-size: 23px; }
	}
	@media (max-width: 360px) {
		.latest { width: 82%; padding: 11px; }
		.latest strong { font-size: 21px; }
	}
</style>
