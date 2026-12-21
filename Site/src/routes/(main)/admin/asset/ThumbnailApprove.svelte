<script lang="ts">
	import User from "#components/User.svelte"
	import { m } from "#lib/paraglide/messages.js"
	import { invalidateAll } from "$app/navigation"
	import { approveThumbnail, denyThumbnail } from "./actions.remote.js"

	const { thumbnail, onissue }: {
		thumbnail: import("./$types").PageData["thumbnails"][number]
		onissue(message?: string): void
	} = $props()

	const approve = $derived(approveThumbnail.for(thumbnail.version))
	const deny = $derived(denyThumbnail.for(thumbnail.version))
	const pending = $derived(approve.pending + deny.pending > 0)
	const preview = $derived(`/admin/asset/thumbnail?id=${thumbnail.id}&version=${thumbnail.version}`)
	let image = $state<"loading" | "ready" | "failed">("loading")

	const review: Parameters<typeof approve.enhance>[0] = async ({ fields, submit }) => {
		onissue()
		if (await submit()) return
		// Keep the issue visible even when refreshing removes this card.
		onissue(fields.allIssues()?.[0]?.message)
		await invalidateAll()
	}
</script>

<div class="card col-span-2 flex flex-col gap-2 p-3 light-text">
	<a href={preview} target="_blank" rel="noopener">
		<img
			src={preview}
			alt={thumbnail.name}
			loading="lazy"
			class="w-full aspect-video rounded-1"
			onload={() => image = "ready"}
			onerror={() => image = "failed"} />
	</a>
	<strong>{m.place_thumbnail_label()}</strong>
	<span>{thumbnail.name} (#{thumbnail.id})</span>
	{#if thumbnail.uploader}
		<User user={thumbnail.uploader} />
	{/if}
	{#if image === "failed"}
		<span role="alert" class="text-red-500">{m.place_thumbnail_review_unavailable()}</span>
	{/if}
	<div class="flex gap-2 mt-auto">
		<form {...approve.enhance(review)} class="flex-1">
			<input {...approve.fields.placeId.as("hidden", String(thumbnail.id))} />
			<button class="btn btn-sm btn-secondary w-full" disabled={pending || image !== "ready"}>
				{m.place_thumbnail_review_approve()}
			</button>
		</form>
		<form {...deny.enhance(review)} class="flex-1">
			<input {...deny.fields.placeId.as("hidden", String(thumbnail.id))} />
			<button class="btn btn-sm btn-red-secondary w-full" disabled={pending}>
				{m.place_thumbnail_review_deny()}
			</button>
		</form>
	</div>
</div>
