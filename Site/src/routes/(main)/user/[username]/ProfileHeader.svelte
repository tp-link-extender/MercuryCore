<script lang="ts">
	import type { Snippet } from "svelte"
	import EllipsisMenu from "#components/EllipsisMenu.svelte"
	import ReportButton from "#components/ReportButton.svelte"
	import User from "#components/User.svelte"
	import type { rerenderForm } from "#lib/interactions.remote.ts"
	import { m } from "#lib/paraglide/messages.js"
	import permissionLevels from "#lib/permissionLevels.ts"
	import { tooltip } from "#lib/ui/tooltip.ts"
	import { encode } from "#lib/urlName.ts"
	import type { PageData } from "./$types"
	import BannerForm from "./BannerForm.svelte"
	import Interactions from "./Interactions.svelte"
	import ProfileNote from "./ProfileNote.svelte"
	import ProfileStats from "./ProfileStats.svelte"
	import type { BannerChange } from "./profileLayout.ts"

	const { data, owner, rerender, editingAbout, editActions, bannerChange, onedit, onbannerchange }: {
		data: PageData
		owner: boolean
		rerender: ReturnType<typeof rerenderForm.for>
		editingAbout: boolean
		/** Present while the layout is being edited. */
		editActions?: Snippet
		bannerChange?: BannerChange
		onedit(): void
		onbannerchange(change?: BannerChange): void
	} = $props()
	const place = $derived(bannerChange?.kind === "place" ? data.places.find(item => item.id === bannerChange.id) : bannerChange ? undefined : data.bannerPlace)
	const perms = $derived(permissionLevels(data.permissionLevel))
	const previewImage = (file: File) => (image: HTMLImageElement): (() => void) => {
		const url = URL.createObjectURL(file)
		image.src = url
		return () => URL.revokeObjectURL(url)
	}
</script>

<div class="cover">
	{#if bannerChange?.kind === "upload"}
		<img {@attach previewImage(bannerChange.files[0])} alt="" />
	{:else if place}
		{const href = $derived(`/place/${place.id}/${encode(place.name)}`)}
		<img src="{href}/thumbnail/{place.thumbnail}" alt="" />
		<a class="place-link" {href} aria-label={m.profile_place_link({ name: place.name })} {@attach tooltip}>
			<fa fa-link></fa><span class="truncate">{place.name}</span>
		</a>
	{:else if !bannerChange && data.profileBanner}
		<img src="/assets/profile-cover?user={encodeURIComponent(data.id)}&version={data.profileBanner}" alt="" />
	{/if}
	{#if owner && (editActions || data.bannerPending)}
		<BannerForm {data} change={bannerChange} disabled={editingAbout} onpick={next => {
			onedit()
			onbannerchange(next)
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
	<ProfileStats {data} {owner} />
	<div class={["actions", { "owner-actions": owner && !editActions }]}>
		{#if owner && editActions}
			{@render editActions()}
		{:else if owner}
			<button class="btn btn-primary" disabled={editingAbout} onclick={onedit}>
				<fa fa-pencil class="pr-2"></fa>{m.profile_edit()}
			</button>
			<a class="btn btn-secondary" href="/character"><fa fa-user class="pr-2"></fa>{m.profile_edit_avatar()}</a>
		{:else if !data.restricted}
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

<style>
	.cover { position: relative; background: var(--accent) url("/profile-cover.png") center / cover; aspect-ratio: 6; min-height: 142px; border-radius: var(--rounding-lg); }
	.place-link {
		position: absolute;
		right: 14px;
		bottom: 14px;
		display: flex;
		align-items: center;
		gap: 8px;
		max-width: 55%;
		padding: 9px 13px;
		border-radius: var(--rounding);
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
	.actions { display: flex; align-items: center; gap: 9px; }
	.actions > .btn { text-align: center; white-space: nowrap; }
	.owner-actions { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); align-items: stretch; }
	.owner-actions > .btn { display: flex; align-items: center; justify-content: center; }
	@media (max-width: 1023px) {
		.identity { grid-template-columns: auto minmax(0, 1fr); gap: 16px 12px; padding: 8px 0 0; }
		.portrait { --size: 96px; margin-top: -46px; border-width: 4px; }
		.actions { grid-column: 1 / -1; }
		.name { font-size: 13px; }
		h1 { font-size: 25px; }
	}
	@media (max-width: 767px) {
		.cover { aspect-ratio: auto; border-radius: 0; margin-inline: -1rem; }
		.cover:has(+ .identity :global([data-profile-note])) .place-link { max-width: min(55%, 100% - 260px); }
		.actions > .btn { padding-inline: 6px; }
	}
</style>
