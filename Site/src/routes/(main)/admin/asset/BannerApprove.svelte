<script lang="ts">
	import { onMount } from "svelte"
	import User from "#components/User.svelte"
	import { m } from "#lib/paraglide/messages.js"
	import { invalidateAll } from "$app/navigation"
	import type { PageData } from "./$types"
	import { reviewProfileBanner } from "./actions.remote.ts"

	const { banner, onissue }: {
		banner: PageData["banners"][number]
		onissue(message?: string): void
	} = $props()

	const review = $derived(reviewProfileBanner.for(banner.version))
	const preview = $derived(`/assets/profile-cover?pending&user=${encodeURIComponent(banner.id)}&version=${banner.version}`)
	let image = $state<"loading" | "ready" | "failed">("loading")
	let previewImage: HTMLImageElement

	onMount(() => {
		// The preview may have finished loading before hydration.
		if (previewImage.complete)
			image = previewImage.naturalWidth > 0 ? "ready" : "failed"
	})
</script>

<div class="card col-span-full flex flex-col gap-2 p-3 light-text">
	<div class="flex items-center gap-2">
		<strong>{m.profile_banner()}</strong>
		{#if banner.uploader}<User user={banner.uploader} />{/if}
	</div>
	<a href={preview} target="_blank" rel="noopener">
		<img bind:this={previewImage} src={preview} alt={m.profile_banner()} loading="lazy" class="w-full rounded-1"
			onload={() => image = "ready"} onerror={() => image = "failed"} />
	</a>
	{#if image === "failed"}<span role="alert" class="text-red-500">{m.profile_banner_unavailable()}</span>{/if}
	<form {...review.enhance(async ({ fields, submit }) => {
		onissue()
		if (await submit()) return
		onissue(fields.allIssues()?.[0]?.message)
		await invalidateAll()
	})} class="flex gap-2">
		<input {...review.fields.owner.as("hidden", banner.id)} />
		<button name={review.fields.decision.as("text").name} value="approve" class="btn btn-sm btn-secondary" disabled={!!review.pending || image !== "ready"}>
			{m.place_thumbnail_review_approve()}
		</button>
		<button name={review.fields.decision.as("text").name} value="deny" class="btn btn-sm btn-red-secondary" disabled={!!review.pending}>
			{m.place_thumbnail_review_deny()}
		</button>
	</form>
</div>
