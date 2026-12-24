<script lang="ts">
	import { onDestroy, untrack } from "svelte"
	import EllipsisMenu from "#components/EllipsisMenu.svelte"
	import Head from "#components/Head.svelte"
	import LocalDate from "#components/LocalDate.svelte"
	import ReportButton from "#components/ReportButton.svelte"
	import Tab from "#components/Tab.svelte"
	import TabData from "#components/TabData.ts"
	import TabNav from "#components/TabNav.svelte"
	import User from "#components/User.svelte"
	import fade from "#lib/fade.ts"
	import { launcherFiles } from "#lib/launcher.ts"
	import { type Likeable, likePercentage, vote } from "#lib/like2.ts"
	import { m } from "#lib/paraglide/messages.js"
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
		`${votes.likeCount} like${votes.likeCount === 1 ? "" : "s"}`
	)
	const dislikeLabel = $derived(
		`${votes.dislikeCount} dislike${votes.dislikeCount === 1 ? "" : "s"}`
	)

	const statistics = $derived([
		{ date: place.created, title: "Created" },
		{ date: place.updated, title: "Updated" },
		{ title: "Server limit", value: place.maxPlayers },
		{ title: "Now playing", value: place.players.length }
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
			fail: name =>
				`Failed to start the server for "${name}". Please try again later.`,
			full: name => m.place_full({ name }),
			"not installed": () =>
				`Install the ${data.siteName} client and start playing now!`,
			ready: name =>
				`The server for "${name}" is ready! Launching the game...`,
			starting: name =>
				`Starting server for "${name}"... This may take a minute.`,
			success: name => `"${name}" is ready to play! Have fun!`,
			waiting: name =>
				`Get ready to join "${name}" by ${place.ownerUser?.username}!`,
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
			<div class="card bg-darker p-4 pb-6 block">
				<div class="flex justify-between">
					<h1 class="text-2xl">{place.name}</h1>
					{#if place.ownerUser?.id === user.id || user.permissionLevel >= 4}
						<div>
							<a
								aria-label="Place settings"
								href="/place/{place.id}/{data.slug}/settings"
								class="btn btn-sm btn-secondary">
								<fa fa-sliders></fa>
							</a>
						</div>
					{/if}
				</div>
				<span class="flex py-2">
					<b class="pr-2">by</b>
					{#if place.ownerUser}
						<User
							user={place.ownerUser}
							size="1.5rem"
							bg="background"
							full
							thin />
					{:else}
						<i>Unknown owner</i>
					{/if}
				</span>
				<small
					class="text-white rounded-2 {online
						? 'bg-emerald-600'
						: 'bg-red-500'} p-2 py-1">
					{online ? "Online" : "Offline"}
				</small>
				<small
					class="text-white rounded-2 bg-purple-600 p-2 py-1">
					{place.clientVersion}
				</small>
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
			<div id="buttons" class="flex flex-col">
				<button
					onclick={launcher.joinPlace}
					class="btn btn-primary"
					popovertarget="ready">
					<img
						src="/place/join.svg"
						alt="Play button icon"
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
							aria-label={votes.likes ? "Unlike" : "Like"}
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
								? "Undislike"
								: "Dislike"}
							class="btn p-0 px-1 text-red-500">
							<fa
								fa-thumbs-down
								class="transition text-lg {votes.dislikes
									? 'text-red-500 hover:text-red-300'
									: 'text-neutral-600 hover:text-neutral-400'}">
							</fa>
						</button>
					</div>
					<div class="flex bg-a2 h-3px">
						<div
							class="bg-emerald-500 transition-width-300"
							role="progressbar"
							aria-label="Likes"
							style="width: {likePct}%"
							aria-valuenow={votes.likeCount}
							aria-valuemin={0}
							aria-valuemax={likeTotal}>
						</div>
						<div
							class="bg-red-500 transition-width-300"
							role="progressbar"
							aria-label="Dislikes"
							style="width: {100 - likePct}%"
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

	<TabNav bind:tabData justify />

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
						<LocalDate date={stat.date} />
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
				alt="{data.siteName} logo"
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
				Download launcher
			</a>
		{/if}
	</div>
</div>
