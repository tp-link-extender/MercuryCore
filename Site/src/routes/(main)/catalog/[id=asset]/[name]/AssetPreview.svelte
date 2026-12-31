<script lang="ts">
	import { onDestroy } from "svelte"
	import Hanger from "#components/Hanger.svelte"
	import LimitedBadge from "#components/LimitedBadge.svelte"
	import ModelPreview from "#components/ModelPreview.svelte"
	import { allowedTypes, packageLoadout } from "#lib/character.ts"
	import { m } from "#lib/paraglide/messages.js"
	import type { PageData } from "./$types"

	const { asset, image, busy }: {
		asset: PageData["asset"]
		image: string
		busy: boolean
	} = $props()

	type Mode = "item" | "worn" | "solo"
	const wearable = $derived(asset.visibility === "Visible" && allowedTypes.includes(asset.type)
		&& (asset.type !== 32 || packageLoadout(asset.items).valid))
	const controller = new AbortController()
	const files = new Map<string, Promise<string>>()
	let appearance = ""
	let checking = false
	let recheck = false
	let view = $state.raw<{ mode: Mode; fitted: string }>({ mode: "item", fitted: "" })
	const mode = $derived(view.mode)
	let loading = $state(false)
	let failed = $state(false)
	const solo = $derived(mode === "solo")
	const wearing = $derived(mode !== "item")

	function discardOutfit(keep?: string): void {
		for (const [key, file] of files) {
			if (key.startsWith("item-") || key === keep) continue
			files.delete(key)
			file.then(url => URL.revokeObjectURL(url), () => {})
		}
	}

	async function checkOutfit(): Promise<void> {
		if (checking || document.hidden || controller.signal.aborted) return
		if (loading) {
			recheck = true
			return
		}
		if (!appearance) return
		checking = true
		const previous = appearance
		try {
			const response = await fetch(`/api/catalog/${asset.id}/preview`, {
				method: "HEAD",
				signal: controller.signal,
			})
			const version = response.headers.get("X-Appearance-Version")
			if (!response.ok || !version || version === previous || appearance !== previous) return
			if (loading) {
				recheck = true
				return
			}
			appearance = version
			discardOutfit()
			if (wearing) await switchMode(mode, true)
		} catch {
			// Keep the current image if a background check goes offline.
		} finally {
			checking = false
		}
	}

	// A page owns at most 3 models and 2 try-on images. No renderer work is requested on page load.
	function preview(target: Mode, model: boolean): Promise<string> {
		const key = `${target}-${model}`
		const cached = files.get(key)
		if (cached) return cached
		const mime = model ? "model/gltf-binary" : "image/png"
		const request: Promise<string> = fetch(`/api/catalog/${asset.id}/preview?mode=${target}`, {
			method: "POST",
			headers: { Accept: mime },
			signal: controller.signal,
		}).then(async response => {
			if (!response.ok || response.headers.get("content-type") !== mime) throw new Error("Preview unavailable")
			const blob = await response.blob()
			controller.signal.throwIfAborted()
			if (files.get(key) !== request) throw new Error("Outdated preview")
			const version = response.headers.get("X-Appearance-Version")
			if (target !== "item" && version && version !== appearance) {
				discardOutfit(key)
				appearance = version
				if (model && target === mode) switchMode(target, true)
			}
			return URL.createObjectURL(blob)
		}).catch(err => {
			if (files.get(key) === request) files.delete(key)
			throw err
		})
		files.set(key, request)
		return request
	}

	const model = $derived.by(() => {
		const target = view.mode
		return () => preview(target, true)
	})

	async function switchMode(target: Mode, refreshing = false): Promise<void> {
		if (loading) return
		loading = target !== "item"
		failed = false
		try {
			const fitted = loading ? await preview(target, false) : ""
			view = { mode: target, fitted }
		} catch {
			if (refreshing) view = { mode: "item", fitted: "" }
			failed = !controller.signal.aborted
		} finally {
			loading = false
			if (recheck) {
				recheck = false
				checkOutfit()
			}
		}
	}

	onDestroy(() => {
		controller.abort()
		for (const file of files.values()) file.then(url => URL.revokeObjectURL(url), () => {})
	})
</script>

<svelte:window onfocus={checkOutfit} />
<svelte:document onvisibilitychange={checkOutfit} />

<div class={["art", { wearing }]}>
	{#if wearable}
		<ModelPreview image={view.fitted || image} {model} item={!wearing} alt={wearing ? m.asset_your_character() : asset.name} busy={busy || loading} />
		<div class="controls">
			{#if wearing}
				<button type="button" class="hats" aria-label={m.asset_other_accessories()} aria-pressed={!solo}
					disabled={loading} onclick={() => switchMode(solo ? "worn" : "solo")}>
					<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5.1 14.2 6.9 6.7Q7.3 5 9.1 5.5L12 6.3l2.9-.8q1.8-.5 2.2 1.2l1.8 7.5M5.7 11.8q6.3 2.5 12.6 0M5.1 14.2q6.9 2.7 13.8 0M5.5 12.9C3.3 13.5 1.6 14.4 1.6 15.6c0 2.2 4.7 3.8 10.4 3.8s10.4-1.6 10.4-3.8c0-1.2-1.7-2.1-3.9-2.7"/>{#if solo}<g><path d="M3 3 21 21" stroke="var(--hat-bg)" stroke-width="4.8"/><path d="M3 3 21 21" stroke-width="2"/></g>{/if}</svg>
				</button>
			{/if}
			<button type="button" class={["btn btn-secondary", { wearing }]} disabled={loading}
				onclick={() => switchMode(wearing ? "item" : "worn")}>
				{#if loading}
					<fa fa-spinner class="animate-spin" aria-label={m.asset_preview_loading()}></fa>
				{:else}
					<Hanger />
				{/if}
				{wearing ? m.asset_take_off() : m.asset_try_on()}
			</button>
		</div>
		{#if failed}
			<p role="alert">{m.asset_preview_failed()}</p>
		{/if}
	{:else}
		<img src={image} alt={asset.name} class={{ busy }} />
	{/if}
	{#if asset.limited}<LimitedBadge detail />{/if}
</div>

<style>
	.art {
		--preview-ratio: 1;
		--preview-bg: var(--accent);
		--preview-offset: 0%;
		--preview-filter: drop-shadow(0 9px 11px #0003);
		--preview-scale: .86;
		--preview-rotate-hint: none;
		--preview-hint-bottom: 110px;
		position: relative;
		align-self: start;
		isolation: isolate;
		width: 100%;
		aspect-ratio: var(--preview-ratio);
		background: var(--preview-bg);
		border-radius: var(--rounding-lg);
		overflow: hidden;
	}
	img { display: block; width: 100%; height: 100%; object-fit: contain; position: absolute; }
	.busy { opacity: .5; }
	.controls { position: absolute; bottom: 12px; left: 12px; display: grid; justify-items: start; gap: 7px; }
	button {
		display: flex;
		justify-content: center;
		align-items: center;
		gap: 7px;
		padding: 6px 10px;
		min-height: 40px;
		font-size: 15px;
		font-weight: 600;
		border-radius: var(--rounding-md);
	}
	.btn.wearing { background: #432e63; border-color: #9f79dd; }
	.btn.wearing:hover { background: #523a77; }
	.hats {
		--hat-bg: #2e2c33;
		width: 40px;
		background: var(--hat-bg);
		color: #f5f4f9;
		padding: 0;
		border: 1px solid #514e58;
		cursor: pointer;
	}
	.hats:hover { --hat-bg: #403a4a; }
	svg { width: 23px; height: 23px; fill: none; stroke: currentColor; stroke-width: 1.65; stroke-linecap: round; stroke-linejoin: round; }
	p { position: absolute; top: 48px; inset-inline: 12px; background: var(--background); padding: 8px; border-radius: var(--rounding); }
	@media (max-width: 767px) {
		.art { --preview-ratio: 1.12; --preview-scale: 1; }
		button { min-height: 42px; }
		.hats { width: 42px; }
	}
	.art.wearing { --preview-scale: 1; }
</style>
