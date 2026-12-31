<script lang="ts">
	import { onMount } from "svelte"
	import User from "#components/User.svelte"
	import { m } from "#lib/paraglide/messages.js"
	import type { PageData } from "./$types"
	import { reviewProfileBanner } from "./actions.remote.ts"
	import { review } from "./review.ts"

	const { banner, onissue }: {
		banner: PageData["banners"][number]
		onissue(message?: string): void
	} = $props()

	const decide = $derived(reviewProfileBanner.for(banner.version))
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
	<form {...decide.enhance(review(onissue))} class="flex gap-2">
		<input {...decide.fields.owner.as("hidden", banner.id)} />
		<button name={decide.fields.decision.as("text").name} value="approve" class="btn btn-sm btn-secondary" disabled={!!decide.pending || image !== "ready"}>
			{m.place_thumbnail_review_approve()}
		</button>
		<button name={decide.fields.decision.as("text").name} value="deny" class="btn btn-sm btn-red-secondary" disabled={!!decide.pending}>
			{m.place_thumbnail_review_deny()}
		</button>
	</form>
</div>
