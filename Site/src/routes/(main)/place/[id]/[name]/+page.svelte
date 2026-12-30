<script lang="ts">
	import { untrack } from "svelte"
	import Carousel from "#components/Carousel.svelte"
	import EllipsisMenu from "#components/EllipsisMenu.svelte"
	import FormIssues from "#components/forms/FormIssues.svelte"
	import Head from "#components/Head.svelte"
	import Play from "#components/Play.svelte"
	import ReportButton from "#components/ReportButton.svelte"
	import Tab from "#components/Tab.svelte"
	import TabData from "#components/TabData.ts"
	import TabNav from "#components/TabNav.svelte"
	import Time from "#components/Time.svelte"
	import User from "#components/User.svelte"
	import { formatDate, formatNumber } from "#lib/i18n.ts"
	import { compatibleDevice } from "#lib/launcher.ts"
	import { type Likeable, likePercentage, vote } from "#lib/like2.ts"
	import { m } from "#lib/paraglide/messages.js"
	import { tabLabel } from "#lib/tabLabel.ts"
	import { tooltip } from "#lib/ui/tooltip.ts"
	import { afterNavigate } from "$app/navigation"
	import { page } from "$app/state"
	import PlaceCard from "../../../games/PlaceCard.svelte"
	import type { PageData } from "./$types"
	import { featurePlaceForm } from "./feature.remote"
	import { likePlaceForm } from "./like.remote"
	import ServerList from "./ServerList.svelte"

	const { data }: { data: PageData } = $props()
	const { place, user, activity } = $derived(data)
	const prefix = $derived(`[${place.clientVersion}] `)
	const title = $derived(place.name.startsWith(prefix) ? place.name.slice(prefix.length) || place.name : place.name)
	const href = $derived(`/place/${place.id}/${data.slug}`)
	const ticket = $derived(place.privateServer && place.privateTicket ? `privateServer=${encodeURIComponent(place.privateTicket)}&` : "")
	const canEdit = $derived(place.ownerUser?.id === user.id || user.permissionLevel >= 4)
	const canFeature = $derived(user.permissionLevel === 5 && !place.privateServer)
	const canPlay = $derived(!place.joinsDisabled || user.permissionLevel >= 3)
	const feature = $derived(featurePlaceForm.for(place.id))
	const like = $derived(likePlaceForm.for(place.id))
	let votes = $derived<Likeable & { dislikeCount: number; likeCount: number }>(data.place)
	const rated = $derived(votes.likeCount + votes.dislikeCount > 0)
	const percentage = $derived(rated ? likePercentage(votes.likeCount, votes.dislikeCount) : 0)
	let play = $state<Play>()
	let tabData = $state(untrack(() => TabData(data.url, ["About", "Servers", "Passes", "Badges"])))

	afterNavigate(({ type, shallow }) => {
		if (type === "goto" && !shallow && page.state.joinPlaceId === String(place.id))
			play?.joinPlace()
	})

	function pulse(event: MouseEvent): void {
		if (!(event.currentTarget instanceof HTMLElement) || matchMedia("(prefers-reduced-motion: reduce)").matches) return
		event.currentTarget.animate([
			{ boxShadow: "0 0 0 1px #ac81ff00" },
			{ boxShadow: "0 0 0 1px #ac81ff", offset: .32 },
			{ boxShadow: "0 0 0 1px #ac81ff00" },
		], { duration: 390, easing: "ease-in-out" })
	}
</script>

<Head name={data.siteName} title={place.name} />

<div class="game light-text">
	<img class="cover" src="{href}/thumbnail/{data.thumbnail}?{ticket}v={place.thumbnailVersion ?? ''}" alt={m.place_thumbnail_alt()} />
	<div class="identity">
		<img class="icon" src="{href}/icon?{ticket}v={place.iconVersion ?? ''}" alt="" />
		<div class="min-w-0">
			<h1>
				{#if place.featured}
					<span class="featured-star" role="img" aria-label={m.games_featured()} {@attach tooltip}>
						<fa fa-star aria-hidden="true"></fa>
					</span>
				{/if}
				{title}
			</h1>
			{#if place.ownerUser}
				<a class="author" href="/user/{place.ownerUser.username}">
					<User user={place.ownerUser} size="1.8em" image />
					{m.games_creator({ username: place.ownerUser.username })}
				</a>
			{:else}
				{m.place_unknown_owner()}
			{/if}
		</div>
	</div>
	<div class="launch">
		{#if canPlay}
			{#key place.id}
				<Play bind:this={play} {data} {place} owner={place.ownerUser?.username} gamePage />
			{/key}
		{:else}
			<button class="btn btn-secondary" disabled>{m.place_unavailable()}</button>
		{/if}
		<div class="options">
			<EllipsisMenu>
				<ul class="menu">
					{#if canEdit}
						<li><a class="btn" href="{href}/settings"><fa fa-sliders aria-hidden="true"></fa>{m.nav_settings()}</a></li>
					{/if}
					{#if canFeature}
						<li>
							<form {...feature}>
								<input {...feature.fields.id.as("hidden", place.id)} />
								<button class="btn feature" {...feature.fields.action.as("submit", place.featured ? "unfeature" : "feature")} disabled={!!feature.pending}>
									<fa fa-star aria-hidden="true"></fa>{place.featured ? m.games_remove_featured() : m.games_make_featured()}
								</button>
							</form>
						</li>
					{/if}
					<ReportButton user={place.ownerUser?.username ?? ""} url={href} />
				</ul>
			</EllipsisMenu>
		</div>
		<form class="votes" {...like.enhance(({ fields, submit }) =>
			vote(votes, fields.value().action, (voted = data.place) => (votes = voted), submit)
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
	</div>
	<div class="content">
		{#if canFeature}<FormIssues formData={feature} />{/if}
		<FormIssues formData={like} />
		<TabNav bind:tabData compact labelForTab={tabLabel} />
		<Tab bind:tabData>
			<div class="insights">
				<div><fa fa-clock aria-hidden="true"></fa>{m.place_week({ minutes: formatNumber(activity.minutes) })}</div>
				<div>
					{#if activity.friendCount}
						<span class={["faces", { over: activity.friendCount > 3 }]}>
							{#each activity.friends as friend}
								<img src="/api/avatar/{friend.username}" alt={friend.username} />
							{/each}
							{#if activity.friendCount > 3}<b>+{formatNumber(activity.friendCount - 3)}</b>{/if}
						</span>
					{/if}
					{m.place_friends_played({ count: activity.friendCount })}
				</div>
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
			{#if data.recommended.length}
				{#key place.id}
					<Carousel title={m.place_recommended()}>
						{#each data.recommended as game (game.id)}
							<div class="suggestion"><PlaceCard place={game} /></div>
						{/each}
					</Carousel>
				{/key}
			{/if}
		</Tab>
		<Tab bind:tabData>
			<ServerList
				{place} {canPlay} compatible={compatibleDevice(place, data.mobileDevice)}
				bypassLimit={user.permissionLevel >= 4 || place.players.some(player => player.username === user.username)}
				onJoin={() => play?.joinPlace()} />
		</Tab>
		<Tab bind:tabData><p class="empty">{m.place_no_passes()}</p></Tab>
		<Tab bind:tabData><p class="empty">{m.place_no_badges()}</p></Tab>
	</div>
</div>

<style>
	:global(main):has(> .game) { padding-top: 0; }
	.game {
		--muted: #b6b3c1;
		--panel: #1a191e;
		--link: #c6abff;
		--idle: #d0ceda;
		display: grid;
		position: relative;
		width: min(81%, 840px);
		margin-inline: auto;
		padding-block: 24px 40px;
		font-size: 15px;
		grid-template-columns: minmax(0, 1fr) minmax(15em, 31%);
		grid-template-areas: "cover cover" "identity launch" "content content";
		gap: 1.15em 1.4em;
	}
	.cover { grid-area: cover; width: 100%; aspect-ratio: 16/9; object-fit: cover; border-radius: 14px; }
	.identity { grid-area: identity; display: flex; align-items: start; padding-left: 1em; gap: 1.1em; }
	.icon { width: 7.45em; aspect-ratio: 1; flex: none; border-radius: 1em; margin-top: -3.35em; position: relative; box-shadow: 0 0 0 4px var(--background); }
	h1 { font-size: clamp(21px, 2.62vw, 28px); font-weight: 700; letter-spacing: -.035em; line-height: 1.25; overflow-wrap: anywhere; }
	.featured-star { display: inline-flex; vertical-align: .1em; font-size: .68em; color: #ac81ff; cursor: help; }
	.author { display: inline-flex; align-items: center; gap: .55em; color: var(--light-text); padding-top: .55em; text-decoration: none; overflow-wrap: anywhere; }
	.author:hover { color: var(--link); }
	.launch { grid-area: launch; display: grid; grid-template-columns: 1fr 46px; align-content: start; gap: .65em; }
	.options :global(.dropdown-trigger) { width: 46px; height: 46px; border-radius: 8px; background: var(--accent1); }
	.menu { width: 210px; padding: 6px; background: var(--accent1); border-radius: 10px; box-shadow: 0 6px 22px #0007; }
	.menu :global(.btn) { display: flex; align-items: center; justify-content: flex-start; gap: 10px; width: 100%; padding: 11px; font-weight: 550; }
	.menu :global(fa) { width: 18px; padding: 0; }
	.menu :global(.btn:hover), .options :global(.dropdown-trigger:hover) { background: #282331; }
	.menu :global(.btn.text-red-500) { color: #ff7983; }
	.menu .feature { color: #79b5ff; }
	.menu a { color: var(--light-text); }
	.votes { flex-wrap: wrap; grid-column: 1/-1; display: flex; align-items: center; gap: .55em; font-size: .93em; }
	.votes button { display: inline-flex; align-items: center; justify-content: center; min-width: 4em; height: 2.45em; padding: 0 .5em; gap: .5em; background: var(--accent1); color: var(--idle); border: 0; border-radius: 7px; cursor: pointer; font-weight: 600; transition: color 150ms ease-out, background-color 150ms ease-out; }
	.votes button:hover { background: #312940; }
	.votes button[aria-pressed=true] { background: #302241; color: #46d7a7; }
	.votes button:last-child[aria-pressed=true] { color: #ff7983; }
	.rating { display: grid; min-width: 3em; flex: 1; text-align: center; gap: 5px; font-size: .9em; font-weight: 600; }
	.rating > div { background: var(--accent2); height: 4px; border-radius: 4px; overflow: hidden; }
	.rating .rated { background: #ff6877; }
	.rating > div > div { background: #46d7a7; height: 100%; transition: width .25s ease; }
	.content { grid-area: content; display: grid; gap: 1em; grid-template-columns: minmax(0,1fr); }
	.insights, .insights > div, .faces { display: flex; align-items: center; }
	.insights { gap: 8px; padding-bottom: 1em; }
	.insights > div { gap: 9px; background: var(--panel); font-weight: 550; border-radius: 8px; padding: 8px 12px; min-height: 40px; font-size: .92em; }
	.insights fa { color: var(--idle); }
	.faces { flex: none; }
	.faces > * { width: 24px; height: 24px; background: var(--accent1); border-radius: 50%; box-shadow: 0 0 0 1px var(--panel); }
	.faces > * + * { margin-left: -4px; }
	.faces.over > img + img { margin-left: -9px; }
	.faces b { display: grid; place-content: center; font-size: 10px; width: auto; min-width: 24px; padding-inline: 3px; background: #393743; }
	.description { background: var(--panel); border-radius: 12px; padding: 1.2em; }
	.game :global(h2) { font-size: 1.25em; font-weight: 660; letter-spacing: -.025em; line-height: 1.3; }
	.description p { padding: .65em 0 0; line-height: 1.55; white-space: pre-wrap; overflow-wrap: anywhere; }
	dl { margin: 0; display: grid; grid-template-columns: repeat(6,minmax(0,1fr)); text-align: center; padding: 1.65em 0 2em; gap: 1.3em 0; }
	dt { color: var(--muted); font-size: .92em; }
	dd { margin: 0; padding-top: .3em; font-weight: 640; font-variant-numeric: tabular-nums; }
	.suggestion { width: calc((100% - 36px) / 4); font-size: .9em; }
	.empty { text-align: center; padding-block: 3em; color: var(--muted); }
	@media (max-width: 915px) {
		.game { width: 90%; font-size: 14px; }
		.icon { width: 6.75em; margin-top: -3em; }
	}
	@media (max-width: 705px) {
		.game { width: 93%; }
		.icon { width: 5.7em; margin-top: -2.6em; }
		dl { grid-template-columns: repeat(3,minmax(0,1fr)); }
		.suggestion { width: calc((100% - 24px) / 3); }
	}
	@media (max-width: 630px) {
		.game { width: 92%; grid-template-columns: minmax(0,1fr); grid-template-areas: "cover" "identity" "launch" "content"; padding-top: 16px; }
		.identity { padding: 0 48px 0 .4em; gap: .85em; }
		h1 { font-size: clamp(20px,5.4vw,24px); }
		.icon { width: 4.95em; margin-top: -2.15em; border-radius: .85em; }
		.launch { display: flex; gap: .9em; align-items: center; flex-wrap: wrap; }
		.options { position: absolute; grid-area: identity; top: 0; right: 0; }
		.options :global(.dropdown-trigger) { background: transparent; height: 44px; width: 44px; }
		.votes { justify-content: center; }
		.votes button { min-height: 44px; min-width: 3.5em; }
		.rating { min-width: clamp(3.3em,15vw,5.5em); max-width: 6em; }
		.content { --tab-gap: 0; }
		.content :global(.horizontal > .item) { flex: 1; text-align: center; }
		.insights > div { font-size: .88em; padding-inline: 8px; gap: 6px; }
		.insights { align-items: stretch; }
		.suggestion { width: calc((100% - 12px) / 2); }
	}
	@media (max-width: 355px) {
		.insights { flex-direction: column; }
		.icon { width: 4.15em; margin-top: -1.85em; }
		.votes { gap: 4px; }
		dd { font-size: .92em; }
	}
</style>
