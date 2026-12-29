<script lang="ts">
	import Carousel from "#components/Carousel.svelte"
	import Friend from "#components/Friend.svelte"
	import Head from "#components/Head.svelte"
	import Play from "#components/Play.svelte"
	import Time from "#components/Time.svelte"
	import User from "#components/User.svelte"
	import { formatNumber } from "#lib/i18n.ts"
	import { m } from "#lib/paraglide/messages.js"
	import { encode } from "#lib/urlName.ts"
	import ProfileNote from "../user/[username]/ProfileNote.svelte"
	import type { PageProps } from "./$types"
	import Activity from "./Activity.svelte"

	const { data }: PageProps = $props()
	const user = $derived(data.user)
	const forum = $derived(data.pages.includes("Forum"))
	let friends = $derived(data.friends)

	function expireNotes(): void {
		const now = Date.now()
		const updated = []
		for (const friend of friends)
			updated.push(friend.note && friend.note.expires.getTime() <= now ? { ...friend, note: null } : friend)
		friends = updated.toSorted((a, b) =>
			Number(Boolean(b.note)) - Number(Boolean(a.note)) || a.username.localeCompare(b.username)
		)
	}

	const shortcuts = $derived([
		[m.common_home(), "/home", "fa-house"],
		[m.nav_friends(), "/friends", "fa-user-group"],
		[m.trade_title(), "/trades", "fa-right-left"],
		[m.nav_inventory(), "/inventory", "fa-box-open-full"],
		[m.nav_character(), "/character", "fa-user-pen"],
		[m.nav_create(), "/develop", "fa-plus"],
	])
</script>

<Head name={data.siteName} title={m.common_home()} />

<div class={["ctnr home", { "without-forum": !forum }]}>
	<div class="banner">
		<a class="identity" href="/user/{user.username}">
			<User {user} image size="var(--headshot)" bg="accent" />
			<h1>{m.account_greet_hi({ username: user.username })}</h1>
		</a>
		<a class="btn btn-secondary profile" href="/user/{user.username}">
			<fa class="fa-circle-user" aria-hidden="true"></fa>
			{m.account_view_profile()}
		</a>
	</div>

	<nav class="shortcuts" aria-label={m.common_home()}>
		{#each shortcuts as [title, href, icon]}
			<a {href} aria-current={href === "/home" ? "page" : undefined}>
				<fa class={icon} aria-hidden="true"></fa>{title}
			</a>
		{/each}
	</nav>

	<section class="games">
		<Carousel title={m.account_resume_playing()}
			href={data.places.length ? "/games" : undefined} action={m.account_browse_games()}>
			{#each data.places as place, index (place.id)}
				{const url = $derived(`/place/${place.id}/${encode(place.name)}`)}
				<div class={["game", { latest: !index }]}>
					<img src="{url}/icon?v={place.iconVersion}" alt="" loading={index ? "lazy" : "eager"} />
					<a href={url}>
						{#if !index}
							<span><fa class="fa-clock" aria-hidden="true"></fa> {m.home_last_played()}</span>
						{/if}
						<strong>{place.name}</strong>
						{#if index}<small><Time date={place.lastPlayed} /></small>{/if}
					</a>
					{#if !index}<Play {data} {place} owner={data.latestOwner} />{/if}
				</div>
			{:else}
				<div class="empty">
					<p>{m.account_no_games_played()}</p>
					<a href="/games">{m.account_browse_games()} <fa class="fa-chevron-right" aria-hidden="true"></fa></a>
				</div>
			{/each}
		</Carousel>
	</section>

	<section class="friends">
		<Carousel title={m.nav_friends()} count={formatNumber(data.friendCount)} href="/friends" action={m.account_see_all()}>
			{#each friends as friend (friend.username)}
				<div class="friend">
					{#if friend.note}
						{#key friend.note.expires.getTime()}
							<ProfileNote data={friend} owner={false} compact onexpire={expireNotes} />
						{/key}
					{/if}
					<Friend {friend} />
				</div>
			{:else}
				<p class="empty">{m.account_no_friends()}</p>
			{/each}
		</Carousel>
	</section>

	{#if forum}
		<aside>
			<Carousel title={m.home_forum()} href="/forum" action={m.account_see_all()} forum>
				{#each data.topics as topic (topic.id)}
					<a class="topic" href="/comment/{topic.id}">
						<span>{topic.category}</span>
						<strong>{topic.currentContent}</strong>
						<div class="by">
							<User user={topic.author} image size="1.5rem" />
							<span>{topic.author.username}</span>
							<fa class="fa-messages" aria-label={m.home_replies()}></fa>
							{formatNumber(topic.replies)}
						</div>
					</a>
				{:else}
					<p class="empty">{m.social_no_posts()}</p>
				{/each}
			</Carousel>
			<a class="btn btn-secondary discussion" href="/forum"><fa class="fa-plus" aria-hidden="true"></fa>{m.home_discussion()}</a>
		</aside>
	{/if}
	<Activity {data} />
</div>

<style>
	:global(main:has(> .ctnr.home)) { padding-top: 25px; }
	.home {
		--panel: #19191d;
		--muted: #b6b3c1;
		--link: #c1acf9;
		/* The centre column is 55% of Home after the sidebars and gaps. */
		--headshot: clamp(72px, calc(55cqi / 8), 96px);
		container-type: inline-size;
		display: grid;
		max-width: clamp(75rem, 90vw, 94rem);
		grid-template-columns: 16% minmax(0, 1fr) 23.5%;
		grid-template-areas:
			"banner banner banner"
			"nav games forum"
			"nav friends forum"
			"nav activity forum";
		gap: clamp(22px, 1.6vw, 28px) 2.75%;
		align-items: start;
		color: var(--light-text);
		font-size: 15px;
	}
	.home > :global(*) { min-width: 0; }
	.home :global(h2) { font-size: 21px; font-weight: 600; letter-spacing: -.45px; }
	.home :global(:focus-visible) { outline: 2px solid var(--link); outline-offset: 2px; }
	.home.without-forum {
		grid-template-areas: "banner banner" "nav games" "nav friends" "nav activity";
		grid-template-columns: 21% minmax(0, 1fr);
		max-width: 68rem;
	}
	a { text-decoration: none; }
	.banner, .identity, .profile, .shortcuts a, .by, .discussion {
		display: flex;
		align-items: center;
	}
	.banner {
		grid-area: banner;
		padding-block: 8px;
		gap: 12px;
		justify-content: space-between;
	}
	.identity { color: #fbf9ff; gap: 16px; min-width: 0; }
	h1 { font-size: 28px; font-weight: 600; letter-spacing: -.4px; overflow-wrap: anywhere; }
	.profile {
		padding: 8px 14px;
		gap: 8px;
		font-size: 14px;
		font-weight: 500;
		border-radius: 7px;
		flex: none;
	}
	.shortcuts { grid-area: nav; display: grid; gap: 4px; }
	.shortcuts a { gap: 14px; padding: 13px 16px; color: #d1d0da; border-radius: 8px; font-weight: 450; }
	.shortcuts fa { width: 20px; text-align: center; font-size: 17px; }
	.shortcuts [aria-current] { background: #2b1e45; color: #d4beff; font-weight: 600; }
	.home .shortcuts a:hover { background: #392c51; color: white; }
	.home .identity:hover { color: #dfceff; }
	.games { grid-area: games; container-type: inline-size; }
	.game {
		position: relative;
		isolation: isolate;
		display: flex;
		align-items: end;
		gap: 10px;
		padding: 16px;
		height: clamp(205px, 32cqi, 260px);
		width: 29%;
		border-radius: 12px;
		overflow: hidden;
		background: var(--panel);
	}
	.game img, .game::before, .game a::after { position: absolute; inset: 0; width: 100%; height: 100%; }
	.game img { z-index: -2; object-fit: cover; }
	.game::before { content: ""; z-index: -1; background: linear-gradient(0deg,#0b0912fa,transparent 88%); }
	.game a::after { content: ""; }
	.game a { display: grid; gap: 6px; min-width: 0; color: white; text-shadow: 0 1px 4px #000; }
	.game strong { overflow-wrap: anywhere; font-size: 17px; line-height: 1.2; }
	.game small { color: #e1dfe8; font-size: 13px; }
	.latest { width: 63%; padding: 21px; justify-content: space-between; }
	.latest:only-child { width: 100%; }
	.latest span { font-size: 14px; }
	.latest strong { font-size: 29px; letter-spacing: -.8px; }
	.game strong, .topic strong { display: -webkit-box; line-clamp: 2; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
	.empty { width: 100%; display: grid; justify-items: center; gap: 10px; text-align: center; padding: 8px 0; color: #d1ceda; }
	.empty p { padding: 0; }
	.empty a { color: var(--link); font-size: 14px; }
	.empty a:hover { text-decoration: underline; }
	.empty fa { font-size: 10px; }
	.friends { grid-area: friends; --track-gap: 0px; --fade: 0px; }
	.friend {
		display: flex;
		flex-direction: column;
		justify-content: end;
		align-items: center;
		width: calc(100% / 6);
	}
	.friend:has(> :global([data-profile-note])) { min-width: 132px; }
	.home :global(.pfp img) { clip-path: circle(50%); }
	aside { grid-area: forum; display: grid; gap: 12px; grid-template-columns: minmax(0, 1fr); }
	.topic { display: grid; gap: 7px; padding: 16px; color: var(--light-text); }
	.topic + .topic { border-top: 1px solid #302f38; }
	.topic > span { font-size: 13px; color: var(--link); }
	.topic strong { font-size: 16px; font-weight: 570; line-height: 1.35; overflow-wrap: anywhere; }
	.topic > span, .by span { overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
	.by { gap: 8px; padding-top: 4px; color: var(--muted); font-size: 13px; }
	.by span { flex: 1; }
	.discussion {
		justify-content: center;
		gap: 10px;
		padding: 12px;
		font-weight: 550;
		font-size: 14px;
		border-radius: 9px;
	}
	.home .topic:hover { background: #282331; color: white; }
	@media (min-width: 1024px) and (max-width: 1180px) {
		.home {
			grid-template-columns: 155px minmax(0, 1fr) 252px;
			column-gap: 22px;
			--headshot: max(72px, calc((100cqi - 155px - 252px - 44px) / 8));
		}
		.latest { padding: 14px; }
		.latest strong { font-size: 24px; }
	}
	@media (min-width: 1024px) {
		.home.without-forum { --headshot: 96px; }
	}
	@media (max-width: 1023px) {
		:global(main:has(> .ctnr.home)) { padding-top: 16px; }
		.home, .home.without-forum {
			--headshot: clamp(48px, 17cqi, 76px);
			display: flex;
			flex-direction: column;
			gap: 16px;
			max-width: 700px;
			font-size: 14px;
		}
		.home > :global(*) { width: 100%; }
		.home :global(h2) { font-size: 18px; }
		.friend { width: 20%; }
		.friend:has(> :global([data-profile-note])) { min-width: 118px; }
		.banner { padding-block: 6px; gap: 10px; }
		.identity { gap: 10px; }
		h1 { font-size: 21px; }
		.profile { font-size: 12px; padding: 7px 9px; gap: 6px; }
		.shortcuts { display: none; }
		.games, aside { --track-gap: 9px; --fade: 18%; }
		.game { width: 46%; padding: 13px; height: 159px; }
		.game strong { font-size: 15px; }
		.game small, .latest span { font-size: 12px; }
		.latest { width: 79%; padding: 15px; }
		.latest strong { font-size: 23px; }
		aside { gap: 10px; }
		.topic, .topic + .topic {
			width: 79%;
			min-height: 140px;
			grid-template-rows: auto 1fr auto;
			border: 1px solid #2b2931;
			border-radius: 11px;
			background: var(--panel);
		}
		.topic:only-child { width: 100%; }
	}
	@media (max-width: 380px) {
		.banner, .identity { gap: 7px; }
		.profile fa { display: none; }
	}
	@media (max-width: 360px) {
		.profile { padding-inline: 6px; }
		h1 { font-size: 17px; }
		.latest { width: 82%; padding: 11px; }
		.latest strong { font-size: 21px; }
	}
</style>
