<script lang="ts">
	import AudioPlayer from "#components/AudioPlayer.svelte"
	import User from "#components/User.svelte"
	import fade from "#lib/fade.ts"
	import { formatNumber } from "#lib/i18n.ts"
	import { m } from "#lib/paraglide/messages.js"
	import { encode } from "#lib/urlName.ts"
	import { invalidateAll } from "$app/navigation"
	import {
		approveForm,
		denyForm,
		purgeForm,
		rerenderForm,
	} from "./actions.remote.js"
	import { scriptPreviewPages } from "./scriptPreview.ts"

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
	const rerenderFormFor = $derived(rerenderForm.for(asset.id))
	const purgeFormFor = $derived(purgeForm.for(asset.id))
	const audio = $derived(asset.type === 3)
	const script = $derived(asset.type === 5)
	const mesh = $derived(asset.type === 4)
	const model = $derived(asset.type === 10)
	const kind = $derived(audio ? "audio" : mesh ? "mesh" : script ? "script" : model ? "model" : undefined)
	const version = $derived(asset.fileVersion ?? "legacy")
	const iconUrl = $derived(`/catalog/${asset.id}/${encode(asset.name)}/icon?review=1&version=${version}`)
	const hasPreview = $derived(!audio && !model && !script)
	const canPurge = $derived(Boolean(asset.imageAsset) || mesh)
	const pending = $derived(approveFormFor.pending + denyFormFor.pending > 0)
	let scriptPages = $state.raw<string[]>([])
	let scriptPage = $state(0)
	let scriptLoading = $state(false)
	let scriptFailed = $state(false)
	const decisionDisabled = $derived(pending || (script && scriptPages.length === 0))

	async function loadScriptSource(): Promise<void> {
		if (scriptLoading || !asset.fileVersion) return
		scriptPages = []
		scriptPage = 0
		scriptLoading = true
		scriptFailed = false
		try {
			const response = await fetch(`/admin/asset/script?id=${asset.id}&version=${asset.fileVersion}`, {
				cache: "no-store",
				redirect: "error",
			})
			if (!response.ok) throw new Error()
			const source: unknown = await response.json()
			if (typeof source !== "string") throw new TypeError()
			scriptPages = scriptPreviewPages(source)
		} catch {
			scriptFailed = true
		} finally {
			scriptLoading = false
		}
	}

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
				{#if scriptPages.length}
					{#key scriptPage}
						<textarea
							readonly
							spellcheck={false}
							wrap="off"
							rows={12}
							class="w-full box-border resize-y overflow-auto p-2 bg-[var(--darker)] text-left text-sm font-mono rounded-1"
							aria-label={m.script_review_source()}
							value={scriptPages[scriptPage]}></textarea>
					{/key}
					{#if scriptPages.length > 1}
						<nav class="flex justify-center items-center gap-2" aria-label={m.pagination_label()}>
							<button
								type="button"
								class="btn btn-sm btn-secondary"
								aria-label={m.pagination_previous()}
								onclick={() => scriptPage--}
								disabled={scriptPage === 0}>
								<fa fa-arrow-left></fa>
							</button>
							<span aria-live="polite">{formatNumber(scriptPage + 1)} / {formatNumber(scriptPages.length)}</span>
							<button
								type="button"
								class="btn btn-sm btn-secondary"
								aria-label={m.pagination_next()}
								onclick={() => scriptPage++}
								disabled={scriptPage === scriptPages.length - 1}>
								<fa fa-arrow-right></fa>
							</button>
						</nav>
					{/if}
				{:else}
					{#if scriptFailed || !asset.fileVersion}
						<span role="alert" class="text-red-500">{m.script_review_unavailable()}</span>
					{/if}
					{#if asset.fileVersion}
						<button type="button" class="btn btn-sm btn-primary" onclick={loadScriptSource} disabled={scriptLoading}>
							{scriptLoading ? m.script_review_loading() : m.script_review_source()}
						</button>
					{/if}
				{/if}
			</div>
		{:else}
			<button
				class="text-center bg-transparent duration-300 border-0 cursor-pointer pb-2 rounded-1"
				popovertarget="modal{asset.id}">
				<img
					src={iconUrl}
					loading="lazy"
					alt={asset.name}
					class="w-85%" />
			</button>
			{asset.name}
		{/if}
		<span class="flex min-w-0">
			<strong class="pr-2 shrink-0">by</strong>
			{#if asset.owner}
				<User
					user={asset.owner}
					size="1.5rem"
					thin
					full
					bg="background"
					class="min-w-0 [overflow-wrap:anywhere]" />
			{:else}
				<i>Unknown user</i>
			{/if}
		</span>
	</div>
	<div class="flex flex-col gap-1 p-3">
		<form {...kind ? approveFormFor.enhance(review) : approveFormFor}>
			{#if kind}
				<input {...approveFormFor.fields.kind.as("hidden", kind)} />
				<input {...approveFormFor.fields.version.as("hidden", version)} />
			{/if}
			<button class="btn btn-sm btn-secondary w-full" disabled={decisionDisabled}>{m.place_thumbnail_review_approve()}</button>
		</form>
		<form {...kind ? denyFormFor.enhance(review) : denyFormFor}>
			{#if kind}
				<input {...denyFormFor.fields.kind.as("hidden", kind)} />
				<input {...denyFormFor.fields.version.as("hidden", version)} />
			{/if}
			<button class="btn btn-sm btn-red-secondary w-full" disabled={asset.fileVersion ? decisionDisabled : pending}>{m.place_thumbnail_review_deny()}</button>
		</form>
	</div>
</div>

{#if hasPreview}
	<div
		id="modal{asset.id}"
		class="light-text p-4 text-center w-100 max-w-90vw"
		popover="auto">
		<h2 class="text-base">Asset {asset.name}</h2>
		{#if mesh}
			<div class="text-center pb-3">
				<img
					class="image aspect-1 md:w-80 w-60"
					src={iconUrl}
					loading="lazy"
					alt={asset.name} />
			</div>
		{/if}
		{#if asset.imageAsset}
			<div class="text-center pb-3">
				<h3 class="text-xs pb-3">Image asset</h3>
				<img
					class="image aspect-1 md:w-80 w-60"
					src="/catalog/{asset.imageAsset.id}/{encode(asset.imageAsset.name)}/icon?review=1"
					loading="lazy"
					alt={asset.imageAsset.name} />
			</div>
		{/if}
		{#if mesh || (asset.imageAsset && [11, 12].includes(asset.type))}
			<form {...rerenderFormFor} class="w-full pb-3">
				<button class="btn btn-lg btn-primary w-full">
					<fa fa-arrows-rotate class="pr-1"></fa>
					{m.place_thumbnail_rerender_button()}
				</button>
			</form>
		{/if}
		{#if canPurge}
			<button
				popovertarget="purge{asset.id}"
				class="btn btn-lg btn-red-tertiary w-full">
				<fa fa-trash-xmark class="pr-1"></fa>
				Purge
			</button>
		{/if}
	</div>

	{#if canPurge}
		<div id="purge{asset.id}" class="light-text p-4 w-120 max-w-90vw" popover="auto">
			<h2 class="text-base">Purge {asset.name}</h2>

			<p>Are you sure you want to purge this asset?</p>
			<p>
				<strong>
					This cannot be undone! It will permanently delete the asset, its
					related image asset, and all thumbnails and data associated with it.
				</strong>
				Treat this as a last resort &ndash; the nuclear option.
			</p>

			<div class="flex flex-wrap gap-3">
				<form {...purgeFormFor}>
					<button class="btn btn-danger bg-red-900 border-red-900">
						Yes, do as I say!
					</button>
				</form>
				<button
					class="btn btn-dark"
					popovertarget="purge{asset.id}"
					popovertargetaction="hide">
					Misinput MISINPUT
				</button>
			</div>
		</div>
	{/if}
{/if}

<style>
	.card {
		border: 1px solid var(--accent2);
		button:hover {
			background: var(--darker);
		}
	}

	.image {
		background: var(--accent);
		background-image: linear-gradient(
				45deg,
				var(--darker) 25%,
				transparent 25%,
				transparent 75%,
				var(--darker) 75%
			),
			linear-gradient(
				45deg,
				var(--darker) 25%,
				transparent 25%,
				transparent 75%,
				var(--darker) 75%
			);
		background-size: 20px 20px;
		background-position:
			0 0,
			10px 10px;
	}
</style>
