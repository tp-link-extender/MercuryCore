<script lang="ts">
	import Head from "#components/Head.svelte"
	import NavbarShell from "#components/NavbarShell.svelte"
	import Place from "#components/Place.svelte"
	import User from "#components/User.svelte"
	import { m } from "#lib/paraglide/messages.js"
	import type { StudioPlace } from "#lib/server/db/places.ts"
	import CreateGame from "../publish/CreateGame.svelte"

	const { name, places, placeCount, user, avatar, icon, mode, price, currency }: {
		mode: "develop" | "publish" | "create"
		price?: string
		currency: string
		name: string
		placeCount?: number
		places?: StudioPlace[]
		user: SessionUser
		avatar: string
		icon: string
	} = $props()
	const home = $derived(mode === "develop" ? "/studio/places" : "/studio/publish")
	const title = $derived(mode === "develop" ? m.studio_develop() :
		mode === "create" ? m.studio_create_new() : m.studio_publish_as({ siteName: name }))
	const limited = $derived(user.permissionLevel < 5)
	const canCreate = $derived(!limited || (placeCount !== undefined && placeCount < 5))
	const createLabel = $derived(limited && placeCount !== undefined
		? m.studio_create_new_count({ count: placeCount }) : m.studio_create_new())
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
		<CreateGame {price} {currency} />
	{:else}
		{#if places === undefined}
			<p role="alert">{m.studio_games_unavailable()} <a href={home}>{m.studio_retry()}</a></p>
		{/if}

		<ul>
			{#each places ?? [] as place, num (place.id)}
				<li>
					<Place
						href={mode === "publish" ? `/studio/publish/${place.id}` : `/studio/places/${place.id}/edit`}
						place={{ ...place, thumbnail: `/studio/places/${place.id}/thumbnail` }}
						{num}
						total={places?.length ?? 0} />
				</li>
			{/each}
			<li>
				<a class={["new", !canCreate && "disabled"]}
					href={canCreate ? (mode === "publish" ? "/studio/publish/create" : "/games/create") : undefined}
					aria-disabled={!canCreate || undefined}
					role={canCreate ? undefined : "link"}>
					<div class="place-preview"></div>
					<span class="plus" aria-hidden="true"></span>
					<p>{createLabel}</p>
				</a>
			</li>
		</ul>
	{/if}
</main>
