<script lang="ts">
	import Carousel from "#components/Carousel.svelte"
	import EllipsisMenu from "#components/EllipsisMenu.svelte"
	import Friend from "#components/Friend.svelte"
	import FormIssues from "#components/forms/FormIssues.svelte"
	import Group from "#components/Group.svelte"
	import Head from "#components/Head.svelte"
	import ModelPreview from "#components/ModelPreview.svelte"
	import Place from "#components/Place.svelte"
	import Play from "#components/Play.svelte"
	import ReportButton from "#components/ReportButton.svelte"
	import RTV from "#components/RTV.svelte"
	import User from "#components/User.svelte"
	import { formatNumber } from "#lib/i18n.ts"
	import { avatarModelUrl } from "#lib/character.ts"
	import { prepareAvatar, rerenderForm } from "#lib/interactions.remote.ts"
	import { m } from "#lib/paraglide/messages.js"
	import permissionLevels from "#lib/permissionLevels.ts"
	import { tooltip } from "#lib/ui/tooltip.ts"
	import { encode } from "#lib/urlName.ts"
	import Inventory from "../../inventory/Inventory.svelte"
	import type { PageProps } from "./$types"
	import About from "./About.svelte"
	import BannerForm from "./BannerForm.svelte"
	import Interactions from "./Interactions.svelte"
	import Moderation from "./Moderation.svelte"
	import ProfileLayout from "./ProfileLayout.svelte"
	import ProfileNote from "./ProfileNote.svelte"

	const { data }: PageProps = $props()
	const owner = $derived(data.id === data.user.id)
	let aboutOwner = $state<string>()
	const editingAbout = $derived(owner && aboutOwner === data.id)
	const previewImage = (file: File) => (image: HTMLImageElement): (() => void) => {
		const url = URL.createObjectURL(file)
		image.src = url
		return () => URL.revokeObjectURL(url)
	}
	const perms = $derived(permissionLevels(data.permissionLevel))
	const rerender = $derived(rerenderForm.for(data.username))
	const model = $derived.by(() => {
		const username = data.username
		const version = rerender.result ? rerender.result.modelVersion : data.avatarModel && data.avatarRender
		if (version) return avatarModelUrl(username, version)
		return async (): Promise<string | undefined> => {
			const next = await prepareAvatar({ id: username })
			return next ? avatarModelUrl(username, next) : undefined
		}
	})
	const stats = $derived([
		{ count: data.friendCount, href: owner ? "/friends" : `/user/${data.username}/friends`, label: m.nav_friends() },
		{ count: data.followerCount, href: owner ? "/friends?tab=followers" : `/user/${data.username}/followers`, label: m.account_followers() },
		{ count: data.followingCount, href: owner ? "/friends?tab=following" : `/user/${data.username}/following`, label: m.account_following() },
	])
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
				{const place = $derived(change?.kind === "place" ? data.places.find(item => item.id === change.id) : change ? undefined : data.bannerPlace)}
				<div class="cover">
					{#if change?.kind === "upload"}
						<img {@attach previewImage(change.files[0])} alt="" />
					{:else if place}
						{const href = $derived(`/place/${place.id}/${encode(place.name)}`)}
						<img src="{href}/thumbnail/{place.thumbnail}" alt="" />
						<a class="place-link" {href} aria-label={m.profile_place_link({ name: place.name })} {@attach tooltip}>
							<fa fa-link></fa><span class="truncate">{place.name}</span>
						</a>
					{:else if !change && data.profileBanner}
						<img src="/assets/profile-cover?user={encodeURIComponent(data.id)}&version={data.profileBanner}" alt="" />
					{/if}
					{#if owner && (editActions || data.bannerPending)}
						<BannerForm {data} {change} disabled={editingAbout} onpick={next => {
							edit()
							setChange(next)
						}} />
					{/if}
				</div>
				<header class="identity">
					<div class="portrait">
						<User user={data} image size="var(--size)" bg="accent"
							rerender={{ avatar: rerender.result?.avatar, pending: !!rerender.pending }} />
						{#if !editActions && (owner || data.note)}
							<ProfileNote {data} {owner} />
						{/if}
					</div>
					<div class="name">
						<h1 class={{ "line-through": data.moderated }}>{data.username}</h1>
						<div class="flex flex-wrap gap-2 items-center">
							<b style:color={perms[0]}><fa class={perms[1]}></fa> {perms[2]}</b>
							{#if data.follower}<span class="grey-text">{m.account_follows_you()}</span>{/if}
						</div>
					</div>
					<div class="stats">
						{#each stats as stat}
							<a href={stat.href}>{stat.label}<strong>{formatNumber(stat.count)}</strong></a>
						{/each}
						<RTV amount={data.rtv} symbol={data.currencySymbol} profile />
					</div>
					<div class="actions" class:owner-actions={owner && !editActions}>
						{#if owner && editActions}
							{@render editActions()}
						{:else if owner}
							<button class="btn btn-primary" disabled={editingAbout} onclick={edit}>
								<fa fa-pencil class="pr-2"></fa>{m.profile_edit()}
							</button>
							<a class="btn btn-secondary" href="/character"><fa fa-user class="pr-2"></fa>{m.profile_edit_avatar()}</a>
						{:else}
							<Interactions {data} />
							<EllipsisMenu pad={false} iconClass="text-xl p-2">
								<ul class="p-2 rounded-3">
									<ReportButton user={data.username} url="/user/{data.username}" />
									{#if !data.moderated}
										<li><a href="/trades?with={encodeURIComponent(data.username)}" class="btn light-text pr-0">
											<fa fa-right-left class="pr-2"></fa>{m.profile_trade()}
										</a></li>
									{/if}
								</ul>
							</EllipsisMenu>
						{/if}
					</div>
				</header>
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
						<Carousel title={titles.friends} {controls} href={stats[0].href} action={m.account_see_all()}>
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
						<div class="avatar">
							{#key data.id}
								<ModelPreview
									image={rerender.result?.avatarBody || `/api/avatar/${data.username}-body?r=${data.avatarRender ?? 0}`}
									{model}
									alt={data.username}
									busy={!!rerender.pending}
								/>
							{/key}
							{#if data.user.permissionLevel >= 5}
								<form {...rerender} class="absolute end-3 top-3">
									<button class="btn btn-sm btn-tertiary" aria-label={m.place_thumbnail_rerender_button()} {@attach tooltip} disabled={!!rerender.pending}>
										<fa fa-arrows-rotate></fa>
									</button>
									<FormIssues formData={rerender} />
								</form>
							{/if}
						</div>
					{:else if key === "about"}
						<About owner={owner && !editingLayout} description={data.description} created={data.created}
							bind:editing={() => editingAbout, value => aboutOwner = value ? data.id : undefined} />
					{:else if key === "badges"}
						<p class="empty badges">{m.profile_empty_badges()}</p>
					{:else if key === "inventory"}
						<div class="pt-4">
							<Inventory url={data.url} symbol={data.currencySymbol} username={owner ? undefined : data.username} />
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
	.cover { position: relative; background: var(--accent) url("/profile-cover.png") center / cover; aspect-ratio: 6; min-height: 142px; border-radius: 14px; }
	.place-link {
		position: absolute;
		right: 14px;
		bottom: 14px;
		display: flex;
		align-items: center;
		gap: 8px;
		max-width: 55%;
		padding: 9px 13px;
		border-radius: 8px;
		color: white;
		font-size: 14px;
		font-weight: 550;
		background: #100f16e6;
		text-decoration: none;
	}
	.place-link:hover { background: #352459; }

	.cover img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; border-radius: inherit; }
	.identity {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr) auto auto;
		align-items: center;
		gap: 18px;
		padding: 10px 14px 0;
	}
	.portrait {
		position: relative;
		--size: 140px;
		margin-top: -64px;
		border-radius: 50%;
		border: 5px solid var(--background);
		background: var(--background);
	}
	.portrait :global(.pfp img) { clip-path: circle(50%); }
	.name { display: grid; gap: 4px; font-size: 14px; overflow-wrap: anywhere; }
	h1 { font-size: 30px; font-weight: 650; letter-spacing: -.8px; }
	.stats, .actions { display: flex; align-items: center; }
	.stats { gap: 22px; font-size: 13px; text-align: center; }
	.stats a, .stats :global(.tooltip) { color: var(--muted); text-decoration: none; }
	.stats strong, .stats :global(h2) { display: block; padding-top: 3px; color: var(--light-text); font-size: 21px; line-height: 1.2; font-weight: 650; }
	.stats a:hover strong { color: var(--link); }
	.actions { gap: 9px; }
	.actions > .btn { text-align: center; white-space: nowrap; }
	.owner-actions { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); align-items: stretch; }
	.owner-actions > .btn { display: flex; align-items: center; justify-content: center; }
	.friends { container-type: inline-size; --track-gap: 0px; --fade: 0px; }
	.groups { --track-gap: 20px; }
	.featured { display: grid; grid-template-columns: minmax(0, 1fr); padding-top: 12px; gap: 13px; --play-height: 45px; --play-size: 16px; }
	.empty.no-game { min-height: 136px; }
	@media (min-width: 768px) {
		:global(.half) .groups { --track-gap: 14px; --group-size: calc((100% - 28px) / 3); }
	}
	.avatar {
		--preview-height: 100%;
		--preview-ratio: auto;
		--preview-bg: var(--accent);
		--preview-offset: 0%;
		--preview-radius: 12px;
		position: relative;
		height: 396px;
		margin-top: 14px;
	}
	.empty { display: grid; place-items: center; width: 100%; text-align: center; min-height: 86px; padding: 0; }
	.badges { min-height: 170px; }
	@media (max-width: 1023px) {
		.identity { grid-template-columns: auto minmax(0, 1fr); gap: 16px 12px; padding: 8px 0 0; }
		.portrait { --size: 96px; margin-top: -46px; border-width: 4px; }
		.stats, .actions { grid-column: 1 / -1; }
		.stats { display: grid; grid-template-columns: repeat(4, 1fr); gap: 4px; }
		.name { font-size: 13px; }
		h1 { font-size: 25px; }
	}
	@media (max-width: 767px) {
		:global(main:has(> .profile)) { padding-top: 0; }
		.cover { aspect-ratio: auto; border-radius: 0; margin-inline: -1rem; }
		.cover:has(+ .identity [data-profile-note]) .place-link { max-width: min(55%, 100% - 260px); }
		.profile { font-size: 15px; }
		.stats { font-size: 12px; }
		.stats strong, .stats :global(h2) { font-size: 19px; }
		.actions > .btn { padding-inline: 6px; }
		.groups { --group-size: 158px; --group-padding: 14px; --track-gap: 12px; }
		.avatar { height: 332px; }
		.badges { min-height: 110px; }
	}
</style>
