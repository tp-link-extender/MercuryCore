<script lang="ts">
	import { refreshHeadshots } from "#lib/headshots.ts"
	import FormIssues from "#components/forms/FormIssues.svelte"
	import ModelPreview from "#components/ModelPreview.svelte"
	import { avatarModelUrl } from "#lib/character.ts"
	import { prepareAvatar, type rerenderForm } from "#lib/interactions.remote.ts"
	import { m } from "#lib/paraglide/messages.js"
	import { tooltip } from "#lib/ui/tooltip.ts"
	import type { PageData } from "./$types"

	const { data, rerender }: {
		data: PageData
		rerender: ReturnType<typeof rerenderForm.for>
	} = $props()
	const model = $derived.by(() => {
		if (data.restricted) return undefined
		const username = data.username
		const version = rerender.result ? rerender.result.modelVersion : data.avatarModel && data.avatarRender
		if (version) return avatarModelUrl(username, version)
		return async (): Promise<string | undefined> => {
			const next = await prepareAvatar({ id: username })
			if (!next?.version) return
			refreshHeadshots(username, next.version)
			return next.model ? avatarModelUrl(username, next.version) : undefined
		}
	})
</script>

<div class="avatar">
	{#key data.id}
		<ModelPreview
			image={rerender.result?.avatarBody || `/api/avatar/${data.username}-body?r=${data.avatarRender ?? 0}`}
			{model}
			alt={data.username}
			busy={!!rerender.pending}
		/>
	{/key}
	{#if !data.restricted && data.user.permissionLevel >= 5}
		<form {...rerender} class="absolute end-3 top-3">
			<button class="btn btn-sm btn-tertiary" aria-label={m.place_thumbnail_rerender_button()} {@attach tooltip} disabled={!!rerender.pending}>
				<fa fa-arrows-rotate></fa>
			</button>
			<FormIssues formData={rerender} />
		</form>
	{/if}
</div>

<style>
	.avatar {
		--preview-height: 100%;
		--preview-ratio: auto;
		--preview-bg: var(--accent);
		--preview-offset: 0%;
		position: relative;
		height: 396px;
		margin-top: 14px;
	}
	@media (max-width: 767px) {
		.avatar { height: 332px; }
	}
</style>
