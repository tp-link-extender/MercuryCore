<script lang="ts">
	
	import Head from "#components/Head.svelte"
	import NavbarShell from "#components/NavbarShell.svelte"
	import Place from "#components/Place.svelte"
	import User from "#components/User.svelte"
	import { m } from "#lib/paraglide/messages.js"
import { tooltip } from "#lib/ui/tooltip.ts"
	import CreateGame from "../publish/CreateGame.svelte"

	const { name, places, placeCount, limit, creationIssue, user, avatar, icon, mode, price, currency, legacy, model, page, pages, publicationId, account }: {
		account?: number
		model?: boolean
		page?: number
		pages?: number
		publicationId?: string
		legacy: boolean
		mode: "develop" | "publish" | "create"
		price?: string
		currency: string
		name: string
		placeCount?: number
		limit?: number
		creationIssue?: string
		places?: { id: number; name: string; preview?: string; revision?: string; visibility?: string }[]
		user: SessionUser
		avatar: string
		icon: string
	} = $props()
	const suffix = $derived(legacy ? "?studio=2013" : "")
	const base = $derived(model ? "/studio/selection" : "/studio/publish")
	const home = $derived(mode === "develop" ? "/studio/places" : `${base}${suffix}`)
	const createUrl = $derived(mode === "develop" ? "/games/create" : `${base}/create${suffix}`)
	const title = $derived.by(() => {
		if (mode === "develop") return m.studio_develop()
		if (mode === "create") return model ? m.studio_model_create() : m.studio_create_new()
		if (model) return legacy ? m.studio_upload_selection({ siteName: name }) : m.studio_selection({ siteName: name })
		return legacy ? m.studio_upload_as({ siteName: name }) : m.studio_publish_as({ siteName: name })
	})
	const placeUrl = (place: { id: number; name: string; revision?: string }): string =>
		model ? `/studio/selection/${place.id}${legacy ? `#account=${account}&revision=${place.revision}&name=${encodeURIComponent(place.name)}` : ""}` :
		mode === "develop" ? `/studio/places/${place.id}/edit` :
		`/studio/publish/${place.id}${legacy ? `#name=${encodeURIComponent(place.name)}` : ""}`
	const canCreate = $derived(!creationIssue)
	const createLabel = $derived(limit !== undefined && placeCount !== undefined
		? m.studio_create_new_count({ count: placeCount, limit }) : m.studio_create_new())
</script>

<Head name={m.client_studio_title({ siteName: name })} {title} />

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
			<p role="alert">{creationIssue} <a href={home}>{model ? m.studio_model_back() : m.studio_back()}</a></p>
		{:else}
			<CreateGame {price} {currency} {legacy} {home} {createUrl} {model} {publicationId} {account} />
		{/if}
	{:else}
		{#if places === undefined}
			<p role="alert">{model ? m.studio_models_unavailable() : m.studio_games_unavailable()} <a href={home}>{m.studio_retry()}</a></p>
		{/if}

		<ul class={{ models: model }}>
			{#each places ?? [] as place, num (place.id)}
				<li data-revision={place.revision}>
					<Place
						href={placeUrl(place)}
						place={{ ...place, thumbnail: place.preview ?? `/studio/places/${place.id}/thumbnail` }}
						{num}
						total={places?.length ?? 0} />
					{#if place.visibility === "Pending"}<small>{m.studio_model_pending()}</small>{/if}
				</li>
			{/each}
			<li>
				<a class={["new", !canCreate && "disabled"]}
					href={canCreate ? createUrl : undefined}
					aria-disabled={!canCreate || undefined}
					{@attach tooltip} data-tooltip={creationIssue}
					role={canCreate ? undefined : "link"}>
					<div class="place-preview"></div>
					<span class="plus" aria-hidden="true"></span>
					<p>{createLabel}</p>
				</a>
			</li>
		</ul>
		{#if model && page && pages && pages > 1}
			<div class="model-pages">
				{#if page > 1}<a href="/studio/selection/page/{page - 1}{suffix}">{m.pagination_previous()}</a>{/if}
				{page} / {pages}
				{#if page < pages}<a href="/studio/selection/page/{page + 1}{suffix}">{m.pagination_next()}</a>{/if}
			</div>
		{/if}
	{/if}
</main>
