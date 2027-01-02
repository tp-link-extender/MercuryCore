<script lang="ts">
	import { headshotUrl } from "#lib/headshots.ts"
	import Time from "#components/Time.svelte"
	import { formatDate, formatNumber } from "#lib/i18n.ts"
	import { m } from "#lib/paraglide/messages.js"
	import type { PageData } from "./$types"

	const { place, activity }: {
		place: PageData["place"]
		activity: PageData["activity"]
	} = $props()
</script>

<div class="insights">
	<div><fa fa-clock aria-hidden="true"></fa>{m.place_week({ minutes: formatNumber(activity.minutes) })}</div>
	{#if activity.friendCount}
		<div>
			<span class={["faces", { over: activity.friendCount > 3 }]}>
				{#each activity.friends as friend}
					<img src={headshotUrl(friend.username)} alt={friend.username} />
				{/each}
				{#if activity.friendCount > 3}<b>+{formatNumber(activity.friendCount - 3)}</b>{/if}
			</span>
			{m.place_friends_played({ count: activity.friendCount })}
		</div>
	{/if}
</div>
<section class="description">
	<h2>{m.studio_description()}</h2>
	<p>{place.description ?? ""}</p>
</section>
<dl>
	<div><dt>{m.place_version()}</dt><dd>{place.clientVersion}</dd></div>
	<div><dt>{m.place_playing()}</dt><dd>{formatNumber(place.players.length)}</dd></div>
	<div><dt>{m.place_visits()}</dt><dd>{formatNumber(activity.visits)}</dd></div>
	<div><dt>{m.place_created()}</dt><dd>{formatDate(place.created)}</dd></div>
	<div><dt>{m.place_updated()}</dt><dd><Time date={place.updated} /></dd></div>
	<div><dt>{m.place_server_size()}</dt><dd>{place.maxPlayers ? formatNumber(place.maxPlayers) : "∞"}</dd></div>
</dl>

<style>
	.insights, .insights > div, .faces { display: flex; align-items: center; }
	.insights { gap: 8px; padding-bottom: 1em; }
	.insights > div { gap: 9px; background: var(--panel); font-weight: 550; border-radius: var(--rounding-md); padding: 8px 12px; min-height: 40px; font-size: .92em; }
	.insights fa { color: var(--idle); }
	.faces { flex: none; }
	.faces > * { width: 24px; height: 24px; background: var(--accent1); border-radius: 50%; box-shadow: 0 0 0 1px var(--panel); }
	.faces > * + * { margin-left: -4px; }
	.faces.over > img + img { margin-left: -9px; }
	.faces b { display: grid; place-content: center; font-size: 10px; width: auto; min-width: 24px; padding-inline: 3px; background: #393743; }
	.description { background: var(--panel); border-radius: var(--rounding-lg); padding: 1.2em; }
	.description p { padding: .65em 0 0; line-height: 1.55; white-space: pre-wrap; overflow-wrap: anywhere; }
	dl { margin: 0; display: grid; grid-template-columns: repeat(6,minmax(0,1fr)); text-align: center; padding: 1.65em 0 2em; gap: 1.3em 0; }
	dt { color: var(--muted); font-size: .92em; }
	dd { margin: 0; padding-top: .3em; font-weight: 640; font-variant-numeric: tabular-nums; }
	@media (max-width: 705px) {
		dl { grid-template-columns: repeat(3,minmax(0,1fr)); }
	}
	@media (max-width: 630px) {
		.insights > div { font-size: .88em; padding-inline: 8px; gap: 6px; }
		.insights { align-items: stretch; }
	}
	@media (max-width: 355px) {
		.insights { flex-direction: column; }
		dd { font-size: .92em; }
	}
</style>
