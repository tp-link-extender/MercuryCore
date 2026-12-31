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
	import User from "#components/User.svelte"
	import { compatibleDevice } from "#lib/launcher.ts"
	import { m } from "#lib/paraglide/messages.js"
	import { placeTitle } from "#lib/placeTitle.ts"
	import { tabLabel } from "#lib/tabLabel.ts"
	import { tooltip } from "#lib/ui/tooltip.ts"
	import { afterNavigate } from "$app/navigation"
	import { page } from "$app/state"
	import PlaceCard from "../../../games/PlaceCard.svelte"
	import type { PageData } from "./$types"
	import About from "./About.svelte"
	import { featurePlaceForm } from "./feature.remote"
	import { likePlaceForm } from "./like.remote"
	import ServerList from "./ServerList.svelte"
	import Votes from "./Votes.svelte"

	const { data }: { data: PageData } = $props()
	const { place, user, activity } = $derived(data)
	const title = $derived(placeTitle(place.name, place.clientVersion))
	const href = $derived(`/place/${place.id}/${data.slug}`)
	const ticket = $derived(place.privateServer && place.privateTicket ? `privateServer=${encodeURIComponent(place.privateTicket)}&` : "")
	const canEdit = $derived(place.ownerUser?.id === user.id || user.permissionLevel >= 4)
	const canFeature = $derived(user.permissionLevel === 5 && !place.privateServer)
	const canPlay = $derived(!place.joinsDisabled || user.permissionLevel >= 3)
	const feature = $derived(featurePlaceForm.for(place.id))
	const like = $derived(likePlaceForm.for(place.id))
	let play = $state<Play>()
	let tabData = $state(untrack(() => TabData(data.url, ["About", "Servers", "Passes", "Badges"])))

	afterNavigate(({ type, shallow }) => {
		if (type === "goto" && !shallow && page.state.joinPlaceId === String(place.id))
			play?.joinPlace()
	})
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
				<Play bind:this={play} {data} {place} owner={place.ownerUser?.username} gamePage variant="success" />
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
		<Votes place={data.place} />
	</div>
	<div class="content">
		{#if canFeature}<FormIssues formData={feature} />{/if}
		<FormIssues formData={like} />
		<TabNav bind:tabData compact labelForTab={tabLabel} />
		<Tab bind:tabData>
			<About {place} {activity} />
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
			{#key place.id}
				<ServerList
					{place} {canPlay} canClose={canEdit} compatible={compatibleDevice(place, data.mobileDevice)}
					bypassLimit={user.permissionLevel >= 4 || place.players.some(player => player.username === user.username)}
					onJoin={() => play?.joinPlace()} />
			{/key}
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
	.cover { grid-area: cover; width: 100%; aspect-ratio: 16/9; object-fit: cover; border-radius: var(--rounding-lg); }
	.identity { grid-area: identity; display: flex; align-items: start; padding-left: 1em; gap: 1.1em; }
	.icon { width: 7.45em; aspect-ratio: 1; flex: none; border-radius: var(--rounding-xl); margin-top: -3.35em; position: relative; box-shadow: 0 0 0 4px var(--background); }
	h1 { font-size: clamp(21px, 2.62vw, 28px); font-weight: 700; letter-spacing: -.035em; line-height: 1.25; overflow-wrap: anywhere; }
	.featured-star { display: inline-flex; vertical-align: .1em; font-size: .68em; color: #ac81ff; cursor: help; }
	.author { display: inline-flex; align-items: center; gap: .55em; color: var(--light-text); padding-top: .55em; text-decoration: none; overflow-wrap: anywhere; }
	.author:hover { color: var(--link); }
	.launch { grid-area: launch; display: grid; grid-template-columns: 1fr 46px; align-content: start; gap: .65em; }
	.options :global(.dropdown-trigger) { width: 46px; height: 46px; border-radius: var(--rounding); background: var(--accent1); }
	.menu { width: 210px; padding: 6px; background: var(--accent1); border-radius: var(--rounding-md); box-shadow: 0 6px 22px #0007; }
	.menu :global(.btn) { display: flex; align-items: center; justify-content: flex-start; gap: 10px; width: 100%; padding: 11px; font-weight: 550; }
	.menu :global(fa) { width: 18px; padding: 0; }
	.menu :global(.btn:hover), .options :global(.dropdown-trigger:hover) { background: #282331; }
	.menu :global(.btn.text-red-500) { color: #ff7983; }
	.menu .feature { color: #79b5ff; }
	.menu a { color: var(--light-text); }
	.content { grid-area: content; display: grid; gap: 1em; grid-template-columns: minmax(0,1fr); }
	.game :global(h2) { font-size: 1.25em; font-weight: 660; letter-spacing: -.025em; line-height: 1.3; }
	.suggestion { width: calc((100% - 36px) / 4); font-size: .9em; }
	.empty { text-align: center; padding-block: 3em; color: var(--muted); }
	@media (max-width: 915px) {
		.game { width: 90%; font-size: 14px; }
		.icon { width: 6.75em; margin-top: -3em; }
	}
	@media (max-width: 705px) {
		.game { width: 93%; }
		.icon { width: 5.7em; margin-top: -2.6em; }
		.suggestion { width: calc((100% - 24px) / 3); }
	}
	@media (max-width: 630px) {
		.game { width: 92%; grid-template-columns: minmax(0,1fr); grid-template-areas: "cover" "identity" "launch" "content"; padding-top: 16px; }
		.identity { padding: 0 48px 0 .4em; gap: .85em; }
		h1 { font-size: clamp(20px,5.4vw,24px); }
		.icon { width: 4.95em; margin-top: -2.15em; border-radius: var(--rounding-lg); }
		.launch { display: flex; gap: .9em; align-items: center; flex-wrap: wrap; }
		.options { position: absolute; grid-area: identity; top: 0; right: 0; }
		.options :global(.dropdown-trigger) { background: transparent; height: 44px; width: 44px; }
		.content { --tab-gap: 0; }
		.content :global(.horizontal > .item) { flex: 1; text-align: center; }
		.suggestion { width: calc((100% - 12px) / 2); }
	}
	@media (max-width: 355px) {
		.icon { width: 4.15em; margin-top: -1.85em; }
	}
</style>
