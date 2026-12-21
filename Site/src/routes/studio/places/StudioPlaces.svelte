<script lang="ts">
	
	import Head from "#components/Head.svelte"
	import NavbarShell from "#components/NavbarShell.svelte"
	import Place from "#components/Place.svelte"
	import User from "#components/User.svelte"
import { m } from "#lib/paraglide/messages.js"
	import type { StudioPlace } from "#lib/server/db/places.ts"

	const { name, places, user, avatar, icon }: {
		name: string
		places?: StudioPlace[]
		user: BasicUser
		avatar: string
		icon: string
	} = $props()
</script>

<Head name="{name} Studio" title={m.studio_my_games()} />

<NavbarShell
	siteName={name}
	home="/studio/places"
	{icon}
	links={[[m.studio_my_games(), "/studio/places"], [m.nav_create(), "/games/create"]]}>
	<User class="account" {user} image thin full bg="background" size="2.4rem" rerender={{ avatar }} />
	<form method="post" action="/studio/logout">
		<button class="btn text-red-500"><b>{m.nav_logout()}</b></button>
	</form>
</NavbarShell>

<main class="wrap">
	<h1>{m.studio_my_games()}</h1>
	{#if places === undefined}
		<p role="alert">{m.studio_games_unavailable()} <a href="/studio/places">{m.studio_retry()}</a></p>
	{/if}

	<ul>
		{#each places ?? [] as place, num (place.id)}
			<li>
				<Place
					place={{ ...place, thumbnail: `/studio/places/${place.id}/thumbnail` }}
					{num}
					total={places?.length ?? 0} />
			</li>
		{/each}
		<li>
			<a class="new" href="/games/create">
				<div class="place-preview"></div>
				<span class="plus" aria-hidden="true"></span>
				<p>{m.studio_create_new()}</p>
			</a>
		</li>
	</ul>
</main>
