<script lang="ts">
	
	import { onDestroy, untrack } from "svelte"
	import EllipsisMenu from "#components/EllipsisMenu.svelte"
	import Head from "#components/Head.svelte"
	import ReportButton from "#components/ReportButton.svelte"
	import Tab from "#components/Tab.svelte"
	import TabData from "#components/TabData.ts"
	import TabNav from "#components/TabNav.svelte"
	import Time from "#components/Time.svelte"
	import User from "#components/User.svelte"
import VersionBadge from "#components/VersionBadge.svelte"
	import fade from "#lib/fade.ts"
	import { launcherFiles } from "#lib/launcher.ts"
	import { type Likeable, likePercentage, vote } from "#lib/like2.ts"
	import { m } from "#lib/paraglide/messages.js"
	import { tabLabel } from "#lib/tabLabel.ts"
	import { type LauncherState, PlaceLauncher } from "./launcher.svelte"
	import { likePlaceForm } from "./like.remote"
	import ServerList from "./ServerList.svelte"
	import Thumbnails from "./Thumbnails.svelte"

	const { data } = $props()

	let { user } = $derived(data)

	let place = $state(untrack(() => data.place))
	// Overridden while a vote is being saved, and set again when the place is refreshed
	let votes = $derived<Likeable & { dislikeCount: number; likeCount: number }>(data.place)
	let online = $derived(place.serverPing > Date.now() / 1000 - 35)

	const likeTotal = $derived(votes.likeCount + votes.dislikeCount)
	const likePct = $derived(
		likeTotal > 0
			? likePercentage(votes.likeCount, votes.dislikeCount)
			: 0
	)
	const likeLabel = $derived(
		m.place_like_count({ count: votes.likeCount })
	)
	const dislikeLabel = $derived(
		m.place_dislike_count({ count: votes.dislikeCount })
	)

	const statistics = $derived([
		{ date: place.created, title: m.place_created() },
		{ date: place.updated, title: m.place_updated() },
		{ title: m.place_server_limit(), value: place.maxPlayers },
		{ title: m.place_now_playing(), value: place.players.length }
	])

	// The launcher for the visitor's platform. Anything without a launcher gets the Windows one, as before
	const launcherFile = $derived(
		launcherFiles[data.launcher === "linux" ? "linux" : "windows"]
	)

	const launcher = new PlaceLauncher({
		clientVersion: () => data.clientVersion,
		orbiterURL: () => data.orbiterURL,
		place: () => place,
		scheme: () => data.scheme,
	})

	onDestroy(() => launcher.destroy())

	const launcherMessages: { [_ in LauncherState]: (name: string) => string } =
		Object.freeze({
			fail: name => m.place_launch_failed({ name }),
			full: name => m.place_full({ name }),
			"not installed": () =>
				m.place_launch_not_installed({ siteName: data.siteName }),
			ready: name => m.place_launch_ready({ name }),
			starting: name => m.place_launch_starting({ name }),
			success: name => m.place_launch_success({ name }),
			waiting: name =>
				m.place_launch_waiting({
					name,
					owner: String(place.ownerUser?.username),
				}),
		})
	const launcherMessage = $derived(
		launcherMessages[launcher.current](place.name)
	)

	const isOwner = untrack(() => data.place.ownerUser?.id === user.id)
	let tabData = $state(untrack(() => TabData(data.url, ["Description", "Servers"])))
</script>

<Head name={data.siteName} title={place.name} />

<div class="ctnr light-text">
	<div class="grid grid-cols-1 md:(grid-cols-3 gap-4)">
		<div class="col-span-2 pb-4">
			<Thumbnails
				thumbnails={data.thumbnails}
				privateTicket={place.privateServer ? place.privateTicket : ""}
				id={place.id}
				slug={data.slug} />
		</div>

		<div class="flex flex-col justify-between gap-3">
			<div class="flex flex-col gap-3">
				{#if place.ownerUser?.id === user.id || user.permissionLevel >= 4}
					<a
						href="/place/{place.id}/{data.slug}/settings"
						class="btn btn-sm btn-secondary self-start">
						<fa fa-sliders class="pr-2" aria-hidden="true"></fa>
						{m.nav_settings()}
					</a>
				{/if}
				<div class="card bg-darker p-4 pb-6 block">
					<div class="flex justify-between">
						<h1 class="text-2xl">{place.name}</h1>
					</div>
					<span class="flex py-2">
						<b class="pr-2">{m.place_by()}</b>
						{#if place.ownerUser}
							<User
								user={place.ownerUser}
								size="1.5rem"
								bg="background"
								full
								thin />
						{:else}
							<i>{m.place_unknown_owner()}</i>
						{/if}
					</span>
					<small
						class="text-white rounded-2 {online
							? 'bg-emerald-600'
							: 'bg-red-500'} p-2 py-1">
						{online ? m.place_online() : m.place_offline()}
					</small>
					<VersionBadge version={place.clientVersion} />
					<span class="float-end">
						<EllipsisMenu>
							<ul class="p-2 rounded-3">
								<ReportButton
									user={place.ownerUser?.username || ""}
									url="/place/{place.id}/{data.slug}" />
							</ul>
						</EllipsisMenu>
					</span>
				</div>
			</div>
			<div id="buttons" class="flex flex-col">
				<button
					onclick={launcher.joinPlace}
					class="btn btn-primary"
					popovertarget="ready">
					<img
						src="/place/join.svg"
						alt={m.place_play_button_alt()}
						class="h-8" />
				</button>

				<form
					{...likePlaceForm.enhance(({ fields, submit }) =>
						vote(
							votes,
							fields.value().action,
							(voted = data.place) => (votes = voted),
							submit
						)
					)}
					class="w-full pt-4 px-0 pb-2">
					<input {...likePlaceForm.fields.id.as("hidden", place.id)} />
					<input
						{...likePlaceForm.fields.privateTicket.as(
							"hidden",
							place.privateTicket
						)} />
					<div class="flex justify-between pb-2">
						<button
							{...likePlaceForm.fields.action.as(
								"submit",
								votes.likes ? "unlike" : "like"
							)}
							aria-label={votes.likes
								? m.comment_unlike()
								: m.comment_like()}
							class="btn p-0 px-1 text-emerald-500">
							<fa
								fa-thumbs-up
								class="transition text-lg {votes.likes
									? 'text-emerald-600 hover:text-emerald-300'
									: 'text-neutral-600 hover:text-neutral-400'}">
							</fa>
						</button>
						<button
							{...likePlaceForm.fields.action.as(
								"submit",
								votes.dislikes ? "undislike" : "dislike"
							)}
							aria-label={votes.dislikes
								? m.comment_undislike()
								: m.comment_dislike()}
							class="btn p-0 px-1 text-red-500">
							<fa
								fa-thumbs-down
								class="transition text-lg {votes.dislikes
									? 'text-red-500 hover:text-red-300'
									: 'text-neutral-600 hover:text-neutral-400'}">
							</fa>
						</button>
					</div>
					<div class={["flex h-3px", likeTotal > 0 ? "bg-a2" : "bg-neutral-700"]}>
						<div
							class="bg-emerald-500 transition-width-300"
							role="progressbar"
							aria-label={m.place_likes()}
							style="width: {likePct}%"
							aria-valuenow={votes.likeCount}
							aria-valuemin={0}
							aria-valuemax={likeTotal}>
						</div>
						<div
							class="bg-red-500 transition-width-300"
							role="progressbar"
							aria-label={m.place_dislikes()}
							style="width: {likeTotal > 0 ? 100 - likePct : 0}%"
							aria-valuenow={votes.dislikeCount}
							aria-valuemin={0}
							aria-valuemax={likeTotal}>
						</div>
					</div>
					<div class="flex justify-between">
						<span class="px-2">
							{likeLabel}
						</span>
						<span class="px-2">
							{dislikeLabel}
						</span>
					</div>
				</form>
			</div>
		</div>
	</div>

	<TabNav bind:tabData labelForTab={tabLabel} justify />

	<Tab bind:tabData>
		{place.description || ""}
	</Tab>

	<Tab bind:tabData>
		<ServerList
			canClose={isOwner || user.permissionLevel >= 4}
			id={place.id}
			maxPlayers={place.maxPlayers}
			{online}
			onJoin={launcher.joinPlace}
			players={place.players} />
	</Tab>

	<hr />
	<div class="flex justify-around">
		{#each statistics as stat}
			<div class="text-center">
				<div class="pb-4"><b>{stat.title}</b></div>
				<p>
					{#if stat.date !== undefined}
						<Time date={stat.date} />
					{:else}
						{stat.value}
					{/if}
				</p>
			</div>
		{/each}
	</div>
	<hr />
</div>

<div bind:this={launcher.popover} id="ready" popover="auto">
	<div class="flex flex-col px-6 pt-6 text-center">
		<div class="self-center size-32 -translate-x-1/2">
			<img
				in:fade={{ duration: 500 }}
				src="/assets/icon"
				alt={m.nav_logo_alt({ siteName: data.siteName })}
				class="absolute"
				width="128"
				height="128" />
		</div>
		<span class="text-xl pt-6">
			{launcherMessage}
		</span>
		{#if launcher.current === "not installed"}
			<a
				class="btn btn-primary"
				href="https://setup.{data.domain}/{launcherFile}">
				<fa fa-download class="pr-2"></fa>
				{m.place_download_launcher()}
			</a>
		{/if}
	</div>
</div>
