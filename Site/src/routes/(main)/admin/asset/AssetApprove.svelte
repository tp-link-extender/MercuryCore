<script lang="ts">
	import AudioPlayer from "#components/AudioPlayer.svelte"
	import User from "#components/User.svelte"
	import fade from "#lib/fade.ts"
	import { m } from "#lib/paraglide/messages.js"
	import { encode } from "#lib/urlName.ts"
	import { invalidateAll } from "$app/navigation"
	import AssetPreview from "./AssetPreview.svelte"
	import { approveForm, denyForm } from "./actions.remote.js"
	import ScriptPreview from "./ScriptPreview.svelte"

	const {
		asset,
		num,
		total,
		onissue
	}: {
		asset: import("./$types").PageData["assets"][0]
		num: number
		total: number
		onissue(message?: string): void
	} = $props()

	const approveFormFor = $derived(approveForm.for(asset.id))
	const denyFormFor = $derived(denyForm.for(asset.id))
	const audio = $derived(asset.type === 3)
	const script = $derived(asset.type === 5)
	const model = $derived(asset.type === 10)
	const version = $derived(asset.fileVersion ?? "legacy")
	const token = $derived(asset.reviewToken ?? "none")
	// The token is in the image URLs so that a refreshed queue shows the images its tokens stand for
	const iconUrl = $derived(`/catalog/${asset.id}/${encode(asset.name)}/icon?review=1&version=${version}&token=${token}`)
	const hasPreview = $derived(!audio && !model && !script)
	const previewId = $derived(`modal${asset.id}`)
	const pending = $derived(approveFormFor.pending + denyFormFor.pending > 0)
	let scriptPreview = $state<ScriptPreview>()
	const decisionDisabled = $derived(pending || (script && !scriptPreview?.loaded()))

	const review: Parameters<typeof approveFormFor.enhance>[0] = async ({ fields, submit }) => {
		onissue()
		if (await submit()) return
		onissue(fields.allIssues()?.[0]?.message)
		await invalidateAll()
	}
</script>

<div in:fade|global={{ num, total }} class={["card min-w-0 break-words flex flex-col justify-between", { "col-span-2": audio || script }]}>
	<div class="light-text p-3">
		{#if audio}
			<AudioPlayer id={asset.id} name={asset.name} {version} />
			<span class="break-words">{asset.name}</span>
		{:else if model}
			<img src="/error/mQuestion.svg" alt={asset.name} class="w-85%" />
			<span class="break-words">{asset.name}</span>
			<a class="btn btn-sm btn-secondary w-full whitespace-normal" href="/admin/asset/model?id={asset.id}&version={version}" download>
				{m.model_review_download()}
			</a>
		{:else if script}
			<div class="flex flex-col gap-2">
				<span class="break-words">{asset.name}</span>
				<ScriptPreview bind:this={scriptPreview} id={asset.id} version={asset.fileVersion} />
			</div>
		{:else}
			<button
				class="text-center bg-transparent duration-300 border-0 cursor-pointer pb-2 rounded-1"
				popovertarget={previewId}>
				<img
					src={iconUrl}
					loading="lazy"
					alt={asset.name}
					class="w-85%" />
			</button>
			{asset.name}
		{/if}
		<span class="flex min-w-0">
			<strong class="pr-2 shrink-0">{m.admin_by()}</strong>
			{#if asset.owner}
				<User
					user={asset.owner}
					size="1.5rem"
					thin
					full
					bg="background"
					class="min-w-0 [overflow-wrap:anywhere]" />
			{:else}
				<i>{m.transaction_unknown_user()}</i>
			{/if}
		</span>
	</div>
	<div class="flex flex-col gap-1 p-3">
		<form {...approveFormFor.enhance(review)}>
			<input {...approveFormFor.fields.token.as("hidden", token)} />
			<button class="btn btn-sm btn-secondary w-full" disabled={decisionDisabled}>{m.place_thumbnail_review_approve()}</button>
		</form>
		<form {...denyFormFor.enhance(review)}>
			<input {...denyFormFor.fields.token.as("hidden", token)} />
			<button class="btn btn-sm btn-red-secondary w-full" disabled={asset.fileVersion ? decisionDisabled : pending}>{m.place_thumbnail_review_deny()}</button>
		</form>
	</div>
</div>

{#if hasPreview}
	<AssetPreview {asset} {iconUrl} popoverId={previewId} {token} />
{/if}

<style>
	.card {
		border: 1px solid var(--accent2);
		button:hover {
			background: var(--darker);
		}
	}
</style>
