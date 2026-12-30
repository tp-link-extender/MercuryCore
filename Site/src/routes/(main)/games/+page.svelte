<script lang="ts">
	import Head from "#components/Head.svelte"
	import Pagination from "#components/Pagination.svelte"
	import { formatNumber } from "#lib/i18n.ts"
	import { m } from "#lib/paraglide/messages.js"
	import type { PageProps } from "./$types"
	import FeaturedGames from "./FeaturedGames.svelte"
	import PlaceCard from "./PlaceCard.svelte"

	const { data }: PageProps = $props()
</script>

<Head name={data.siteName} title={m.place_discover()} />

<div class="ctnr games">
	<header>
		<h1>{m.nav_games()} <span>{formatNumber(data.total)}</span></h1>
		<form method="get" onchange={event => event.currentTarget.requestSubmit()}>
			<fieldset aria-label={m.games_platforms()} disabled={data.version === "2013"}>
				<label>
					<input type="checkbox" name="platform" value="desktop" checked={data.platform !== "mobile"} />
					{m.games_desktop()}
				</label>
				<label>
					<input type="checkbox" name="platform" value="mobile" checked={data.platform !== "desktop" && data.version !== "2013"} />
					{m.games_mobile()}
				</label>
			</fieldset>
			{#if data.version === "2013" && data.platform === "desktop"}
				<input type="hidden" name="platform" value="desktop" />
			{/if}
			<select name="version" aria-label={m.place_client_version()} value={data.version}>
				<option value="">{m.games_versions()}</option>
				<option value="2016">2016</option>
				<option value="2013" disabled={data.platform === "mobile"}>2013</option>
			</select>
			<noscript><button class="btn btn-secondary" type="submit">{m.account_sort_apply()}</button></noscript>
		</form>
	</header>

	{#if data.total}
		<div class="gallery">
			{#each data.places.slice(0, 4) as place (place.id)}
				<PlaceCard {place} />
			{/each}
			{#if data.featured.length}
				{#key data.featured}
					<FeaturedGames games={data.featured} first={!data.places.length} />
				{/key}
			{/if}
			{#each data.places.slice(4) as place (place.id)}
				<PlaceCard {place} />
			{/each}
		</div>
		<Pagination totalPages={data.pages} />
	{:else if data.platform || data.version}
		<p class="text-center">{m.games_no_matches()}</p>
	{:else}
		<h2 class="text-center">{m.place_no_games()}</h2>
		<h3 class="pt-4 text-center">{m.place_be_first()}</h3>
	{/if}
</div>

<style>
	.games {
		--muted: #b6b3c1;
		--link: #c6abff;
		max-width: 70rem;
		color: var(--light-text);
		font-size: 15px;
	}
	header, h1, form { display: flex; align-items: center; gap: .65em; }
	header { justify-content: space-between; flex-wrap: wrap; padding-bottom: 1.25em; }
	h1 { font-size: clamp(21px, 3.25vw, 32px); font-weight: 680; gap: .4em; align-items: baseline; letter-spacing: -.03em; }
	h1 span { font-size: .58em; color: var(--muted); font-weight: 480; letter-spacing: normal; }
	fieldset { display: flex; gap: .4em; }
	label, select {
		font-size: .98em;
		font-weight: 540;
		background-color: var(--accent1);
		color: #d4d1de;
		border: 0;
		border-radius: .55em;
		min-height: 40px;
		width: auto;
	}
	select { padding: .6em 2.35em .6em .85em; }
	label {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: .4em;
		padding-inline: .8em;
		cursor: pointer;
	}
	label input {
		width: 1.1em;
		height: 1.1em;
		border-radius: .3em;
		border-color: var(--muted);
	}
	label input:checked { background-color: hsl(var(--hue) 85 55); border-color: transparent; }
	label:has(:checked) { color: white; }
	fieldset:disabled label, fieldset:disabled input { cursor: default; }
	fieldset:disabled label:has(input:not(:checked)) { opacity: .45; }
	fieldset:enabled label:hover, select:hover { background-color: #282331; color: white; }
	label:has(:focus-visible), select:focus-visible { outline: 2px solid var(--link); }
	.gallery {
		display: grid;
		reading-flow: grid-rows;
		grid-template-columns: repeat(4, minmax(0, 1fr));
		gap: 1.35em 1em;
	}
	@media (max-width: 800px) {
		.games { font-size: 14px; }
		.gallery { grid-template-columns: repeat(3, minmax(0, 1fr)); }
	}
	@media (max-width: 560px) {
		.games { font-size: 13px; }
		.gallery { grid-template-columns: repeat(2, minmax(0, 1fr)); column-gap: .8em; }
		header { gap: 1em; }
		form { width: 100%; flex-wrap: wrap; }
		fieldset { flex: 1.5 0 auto; }
		label, select { min-height: 42px; font-size: 1em; }
		label { flex: 1; padding-inline: .45em; }
		select { flex: 1 0 auto; padding-inline: .55em 2.25em; }
	}
</style>
