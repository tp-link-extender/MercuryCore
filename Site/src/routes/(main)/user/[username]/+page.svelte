<script lang="ts">
	import { refreshHeadshots } from "#lib/headshots.ts"
	import Carousel from "#components/Carousel.svelte"
	import Friend from "#components/Friend.svelte"
	import Group from "#components/Group.svelte"
	import Head from "#components/Head.svelte"
	import Place from "#components/Place.svelte"
	import Play from "#components/Play.svelte"
	import { rerenderForm } from "#lib/interactions.remote.ts"
	import { m } from "#lib/paraglide/messages.js"
	import Inventory from "../../inventory/Inventory.svelte"
	import type { PageProps } from "./$types"
	import About from "./About.svelte"
	import AvatarPanel from "./AvatarPanel.svelte"
	import Moderation from "./Moderation.svelte"
	import ProfileHeader from "./ProfileHeader.svelte"
	import ProfileLayout from "./ProfileLayout.svelte"
	import { friendsUrl } from "./ProfileStats.svelte"

	const { data }: PageProps = $props()
	const owner = $derived(data.id === data.user.id)
	let aboutOwner = $state<string>()
	const editingAbout = $derived(owner && aboutOwner === data.id)
	const rerender = $derived(rerenderForm.for(data.username))
	$effect(() => {
		const version = rerender.result?.version
		if (version) refreshHeadshots(data.username, version)
	})
	const titles = $derived({
		about: m.profile_about(),
		avatar: m.account_avatar(),
		badges: m.profile_badges(),
		creations: m.account_creations(),
		featuredGame: m.profile_featured_game(),
		friends: m.nav_friends(),
		groups: m.nav_groups(),
		inventory: m.nav_inventory(),
	})
</script>

<Head name={data.siteName} title={data.username} />

{#key data.id}
	<div class="ctnr profile">
		<Moderation {data} />
		<ProfileLayout saved={data.layout} games={data.places} {titles} counts={{ creations: data.places.length, friends: data.friendCount }}>
			{#snippet banner(edit, editActions, change, setChange)}
				<ProfileHeader {data} {owner} {rerender} {editingAbout} {editActions} bannerChange={change}
					onedit={edit} onbannerchange={setChange} />
			{/snippet}

			{#snippet children(key, controls, editingLayout, featuredGame)}
				{#if key === "creations"}
					<Carousel title={titles.creations} {controls} expandable={data.places.length > 0}>
						{#each data.places as place, num (place.id)}
							<Place {place} {num} total={data.places.length} />
						{:else}
							<p class="empty">{m.account_no_creations()}</p>
						{/each}
					</Carousel>
				{:else if key === "friends"}
					<div class="friends">
						<Carousel title={titles.friends} {controls} href={data.restricted || !data.friendCount ? undefined : friendsUrl(data.username, owner)} action={m.account_see_all()}>
							{#each data.friendPreview as friend (friend.username)}
								<Friend {friend} profile />
							{:else}
								<p class="empty">{m.profile_empty_friends()}</p>
							{/each}
						</Carousel>
					</div>
				{:else if key === "groups"}
					<div class="groups">
						<Carousel title={titles.groups} {controls} expandable={data.groups.length > 0}>
							{#each data.groups as group, num (group.id)}
								<Group {group} {num} total={data.groups.length} />
							{:else}
								<p class="empty">{m.profile_empty_groups()}</p>
							{/each}
						</Carousel>
					</div>
				{:else}
					{@render controls()}
					{#if key === "featuredGame"}
						{const game = $derived(data.places.find(place => place.id === featuredGame))}
						{#if game}
							<div class="featured">
								<Place place={game} num={0} total={1} featured />
								{#key game.id}<Play {data} place={game} owner={data.username} />{/key}
							</div>
						{:else}
							<p class="empty no-game">{m.account_no_creations()}</p>
						{/if}
					{:else if key === "avatar"}
						<AvatarPanel {data} {rerender} />
					{:else if key === "about"}
						<About owner={owner && !editingLayout} description={data.description} created={data.created}
							bind:editing={() => editingAbout, value => aboutOwner = value ? data.id : undefined} />
					{:else if key === "badges"}
						<p class="empty badges">{m.profile_empty_badges()}</p>
					{:else if key === "inventory"}
						<div class="pt-4">
							<Inventory accounts={data.restricted} url={data.url} username={owner ? undefined : data.username} />
						</div>
					{/if}
				{/if}
			{/snippet}
		</ProfileLayout>
	</div>
{/key}

<style>
	:global(main:has(> .profile)) { padding-top: 24px; }
	.profile {
		--muted: #b6b3c1;
		--link: #c1acf9;
		max-width: 70rem;
		font-size: 16px;
		color: var(--light-text);
	}
	.profile :global(:focus-visible) { outline: 2px solid var(--link); outline-offset: 2px; }
	.friends { container-type: inline-size; --track-gap: 0px; --fade: 0px; }
	.groups { --track-gap: 20px; }
	.featured { display: grid; grid-template-columns: minmax(0, 1fr); padding-top: 12px; gap: 13px; --play-height: 45px; --play-size: 16px; }
	.empty.no-game { min-height: 136px; }
	@media (min-width: 768px) {
		:global(.half) .groups { --track-gap: 14px; --group-size: calc((100% - 28px) / 3); }
	}
	.empty { display: grid; place-items: center; width: 100%; text-align: center; min-height: 86px; padding: 0; }
	.badges { min-height: 170px; }
	@media (max-width: 767px) {
		:global(main:has(> .profile)) { padding-top: 0; }
		.profile { font-size: 15px; }
		.groups { --group-size: 158px; --group-padding: 14px; --track-gap: 12px; }
		.badges { min-height: 110px; }
	}
</style>
