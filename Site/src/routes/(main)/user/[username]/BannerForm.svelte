<script lang="ts">
	import Modal from "#components/Modal.svelte"
	import { m } from "#lib/paraglide/messages.js"
	import { autoApproveAssets } from "#lib/permissionLevels.ts"
	import { tooltip } from "#lib/ui/tooltip.ts"
	import type { PageData } from "./$types"
	import type { BannerChange } from "./profileLayout.ts"

	const { data, change, disabled, onpick }: {
		data: PageData
		change?: BannerChange
		disabled: boolean
		onpick(change?: BannerChange): void
	} = $props()
	const choices = $derived(data.places.filter(place => !place.privateServer))
	let modal: Modal
	let file: HTMLInputElement
	let game = $state("")
	let invalid = $state(false)

	function pick(next?: BannerChange): void {
		onpick(next)
		modal.close()
	}

	function preview(): void {
		const files = file.files
		if (!files?.length) return
		if (files[0].size > 10e6 || !["image/png", "image/jpeg", "image/webp"].includes(files[0].type)) {
			invalid = true
			return
		}
		// Clearing the picker on its next opening also empties its live FileList.
		const selection = new DataTransfer()
		selection.items.add(files[0])
		pick({ files: selection.files, kind: "upload" })
	}
</script>

<div class="banner-tools">
	{#if change}
		<span role="status">{change.kind === "upload" && !autoApproveAssets(data.user.permissionLevel) ? m.profile_banner_review() : m.profile_banner_preview()}</span>
	{:else if data.bannerPending}
		<span role="status">{m.profile_banner_pending()}</span>
	{/if}
	<button type="button" class="pen btn btn-secondary" {disabled} aria-haspopup="dialog" aria-label={m.profile_banner_edit()} {@attach tooltip} onclick={() => {
		invalid = false
		file.value = ""
		game = change?.kind === "place" ? String(change.id) : ""
		modal.open()
	}}>
		<fa fa-pencil aria-hidden="true"></fa>
	</button>
</div>

<Modal bind:this={modal} title={m.profile_banner()} style="--modal-width: 31rem">
	<form onsubmit={event => { event.preventDefault(); preview() }}>
		<label for="banner-file">{m.profile_banner_image()}</label>
		<p id="banner-hint">{m.profile_banner_hint()}</p>
		<input id="banner-file" type="file" bind:this={file} required accept="image/png,image/jpeg,image/webp" aria-describedby="banner-hint" onchange={() => invalid = false} />
		<button class="btn btn-primary">{m.profile_upload()}</button>
		{#if invalid}<span role="alert" class="text-red-500">{m.profile_banner_invalid()}</span>{/if}
		{#if data.bannerPending}<span role="status">{m.profile_banner_pending()}</span>{/if}
	</form>
	<section>
		<h3 id="banner-game">{m.profile_place_banner()}</h3>
		{#if choices.length}
			<form onsubmit={event => { event.preventDefault(); pick({ kind: "place", id: Number(game) }) }}>
				<select aria-labelledby="banner-game" bind:value={game} required>
					<option value="" disabled>{m.profile_place_choose()}</option>
					{#each choices as place}
						<option value={String(place.id)}>{place.name}</option>
					{/each}
				</select>
				<button class="btn btn-secondary">{m.profile_place_apply()}</button>
			</form>
		{:else}
			<p>{m.profile_place_empty()}</p>
		{/if}
	</section>
	{#if change || data.profileBanner || data.bannerPlace || data.bannerPending}
		<div class="flex flex-wrap gap-2">
			{#if change}
				<button type="button" class="btn btn-tertiary" onclick={() => pick()}>{m.profile_banner_undo()}</button>
			{/if}
			{#if change?.kind !== "default" && (data.profileBanner || data.bannerPlace || data.bannerPending)}
				<button type="button" class="btn btn-tertiary" onclick={() => pick({ kind: "default" })}>{m.profile_remove()}</button>
			{/if}
		</div>
	{/if}
</Modal>

<style>
	.banner-tools { position: absolute; top: 12px; right: 12px; max-width: calc(100% - 24px); display: flex; align-items: center; gap: 8px; }
	.banner-tools span { background: #100f16e6; color: white; border-radius: var(--rounding); padding: 7px 10px; font-size: 13px; }
	.pen { display: grid; place-items: center; flex: none; width: 42px; height: 42px; padding: 0; border-radius: var(--rounding); font-size: 1rem; }
	h3, label { font-size: 16px; font-weight: 600; }
	section { display: grid; grid-template-columns: minmax(0, 1fr); gap: 10px; border-top: 1px solid var(--accent2); padding-top: 18px; }
	form { display: flex; align-items: center; flex-wrap: wrap; gap: 10px; }
	form span[role="status"] { width: 100%; color: var(--link); font-size: 14px; }
	p { padding: 0; color: var(--muted); font-size: 14px; }
	input, select { flex: 1; min-width: 0; max-width: 100%; }
	select { padding-right: 36px; }
	@media (max-width: 520px) {
		input, select, .btn:not(.pen) { flex: none; width: 100%; }
	}
</style>
