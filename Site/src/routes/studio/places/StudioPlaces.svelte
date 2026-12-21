<script lang="ts">
	import Head from "#components/Head.svelte"
	import NavbarShell from "#components/NavbarShell.svelte"
	import Place from "#components/Place.svelte"
	import User from "#components/User.svelte"
	import { m } from "#lib/paraglide/messages.js"
	import type { StudioPlace } from "#lib/server/db/places.ts"
	import CreateGame from "../publish/CreateGame.svelte"

	const { name, places, placeCount, limit, creationIssue, user, avatar, icon, mode, price, currency, legacy }: {
		legacy: boolean
		mode: "develop" | "publish" | "create"
		price?: string
		currency: string
		name: string
		placeCount?: number
		limit?: number
		creationIssue?: string
		places?: StudioPlace[]
		user: SessionUser
		avatar: string
		icon: string
	} = $props()
	const suffix = $derived(legacy ? "?studio=2013" : "")
	const home = $derived(mode === "develop" ? "/studio/places" : `/studio/publish${suffix}`)
	const title = $derived(mode === "develop" ? m.studio_develop() :
		mode === "create" ? m.studio_create_new() :
		legacy ? m.studio_upload_as({ siteName: name }) : m.studio_publish_as({ siteName: name }))
	const placeUrl = (place: StudioPlace): string =>
		mode === "develop" ? `/studio/places/${place.id}/edit` :
		`/studio/publish/${place.id}${legacy ? `#name=${encodeURIComponent(place.name)}` : ""}`
	const canCreate = $derived(!creationIssue)
	const createLabel = $derived(limit !== undefined && placeCount !== undefined
		? m.studio_create_new_count({ count: placeCount, limit }) : m.studio_create_new())
</script>

<Head name="{name} Studio" {title} />

<NavbarShell
	siteName={name}
	{home}
	{icon}
	links={mode === "develop" ? [[m.studio_develop(), home]] : undefined}>
	<User class="account" {user} image thin full bg="background" size="2.4rem" rerender={{ avatar }} />
	<form method="post" action="/studio/logout">
		<button class="btn text-red-500"><b>{m.nav_logout()}</b></button>
	</form>
</NavbarShell>

<main class="wrap">
	<h1 class="text-center pb-8">{title}</h1>
	{#if mode === "create"}
		{#if creationIssue}
			<p role="alert">{creationIssue} <a href={home}>{m.studio_back()}</a></p>
		{:else}
			<CreateGame {price} {currency} {legacy} {home} />
		{/if}
	{:else}
		{#if places === undefined}
			<p role="alert">{m.studio_games_unavailable()} <a href={home}>{m.studio_retry()}</a></p>
		{/if}

		<ul>
			{#each places ?? [] as place, num (place.id)}
				<li>
					<Place
						href={placeUrl(place)}
						place={{ ...place, thumbnail: `/studio/places/${place.id}/thumbnail` }}
						{num}
						total={places?.length ?? 0} />
				</li>
			{/each}
			<li>
				<a class={["new", !canCreate && "disabled"]}
					href={canCreate ? (mode === "publish" ? `/studio/publish/create${suffix}` : "/games/create") : undefined}
					aria-disabled={!canCreate || undefined}
					title={creationIssue}
					role={canCreate ? undefined : "link"}>
					<div class="place-preview"></div>
					<span class="plus" aria-hidden="true"></span>
					<p>{createLabel}</p>
				</a>
			</li>
		</ul>
	{/if}
</main>
