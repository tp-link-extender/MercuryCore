<script lang="ts">
	import { onMount } from "svelte"
	import { m } from "#lib/paraglide/messages.js"
	import type { ModelViewer } from "#lib/ui/modelPreview.ts"

	const {
		image,
		model,
		alt,
		item = false,
		initial3D = false,
		busy = false,
	}: {
		image: string
		model?: string | (() => Promise<string | undefined>)
		alt: string
		item?: boolean
		initial3D?: boolean
		busy?: boolean
	} = $props()
	let canvas: HTMLCanvasElement
	let viewer: ModelViewer | undefined
	let pending: { source: typeof model; attempt: number; result: Promise<string | undefined> } | undefined
	let seen = $state(false)
	let visible = $state(false)
	let lost = $state(false)
	const hintId = $props.id()
	let show3D = $state<boolean>()
	let ready = $state(false)
	let failed = $state(false)
	let retry = $state(0)
	const enabled = $derived(!!model && (show3D ?? initial3D))
	const mode = $derived(enabled && !failed ? "2D" : "3D")

	onMount(() => {
		const observer = new IntersectionObserver(entries => {
			visible = entries[entries.length - 1].isIntersecting
			if (visible) seen = true
		})
		observer.observe(canvas)
		const fallback = (): void => {
			lost = true
		}
		canvas.addEventListener("webglcontextlost", fallback)
		return () => {
			observer.disconnect()
			canvas.removeEventListener("webglcontextlost", fallback)
			viewer?.dispose()
		}
	})

	$effect(() => {
		const source = model
		const standalone = item
		const attempt = retry
		ready = false
		failed = lost
		if (lost || !enabled || !source || !seen) return
		if (typeof WebGL2RenderingContext === "undefined") {
			failed = true
			return
		}

		const controller = new AbortController()
		const { signal } = controller
		async function display(input: NonNullable<typeof model>): Promise<void> {
			const { createModelViewer } = await import("#lib/ui/modelPreview.ts")
			if (signal.aborted) return
			viewer ??= createModelViewer(canvas)
			let url: string | undefined
			if (typeof input === "string") url = input
			else {
				if (pending?.source !== input || pending.attempt !== attempt)
					pending = { attempt, result: input(), source: input }
				url = await pending.result
			}
			if (signal.aborted) return
			if (!url) {
				failed = true
				return
			}
			await viewer.load(url, signal, standalone)
			if (!signal.aborted) ready = true
		}
		display(source).catch(() => {
			if (signal.aborted) return
			pending = undefined
			failed = true
		})
		return () => controller.abort()
	})

	$effect(() => {
		if (!ready || !visible || !viewer) return
		const current = viewer
		current.setActive(true)
		return () => current.setActive(false)
	})
</script>

<div class="model-preview" aria-busy={busy || (enabled && !failed && !ready)}>
	{#if !ready}
		<img src={image} {alt} draggable="false" />
	{/if}
	<canvas bind:this={canvas} class={{ ready }} aria-label={alt} aria-hidden={!ready}></canvas>
	{#if ready}
		<span class="hint rotate">
			<svg
				width="18"
				height="16"
				viewBox="0 0 24 20"
				fill="none"
				stroke="currentColor"
				stroke-width="1.6"
				stroke-linecap="round"
				stroke-linejoin="round"
				aria-hidden="true"
			>
				<path
					d="M9 15c-4.5-.6-7-2.5-7-5 0-3 4.5-5.5 10-5.5S22 7 22 10c0 2.6-3.1 4.8-8.5 5.3M6 11.5 9.5 15 5 17.5"
				/>
			</svg>{m.character_rotate()}
		</span>
	{:else if failed}
		<span class="hint" role="status">{m.character_fallback()}</span>
	{:else if enabled}
		<span class="sr-only" role="status">{m.character_loading()}</span>
	{/if}
	{#if model && !lost}
		<span class="sr-only" id={hintId}>{m.character_controls()}</span>
		<button
			type="button"
			aria-label={m.character_switch({ mode })}
			aria-describedby={ready ? hintId : undefined}
			onclick={() => {
				if (failed) retry++
				else show3D = !enabled
			}}
			onkeydown={event => {
				if (
					!ready ||
					!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home"].includes(event.key)
				)
					return
				event.preventDefault()
				canvas?.dispatchEvent(new KeyboardEvent("keydown", { key: event.key }))
			}}
		>
			{mode}
		</button>
	{/if}
</div>

<style>
	.model-preview {
		position: relative;
		overflow: hidden;
		aspect-ratio: var(--preview-ratio, 382/410);
		height: var(--preview-height, auto);
		border-radius: var(--preview-radius, var(--rounding-lg));
		background: var(--preview-bg, #222126);
		width: 100%;
	}
	canvas,
	img {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		object-fit: contain;
		user-select: none;
	}
	img {
		transform: translateY(var(--preview-offset, 3%)) scale(var(--preview-scale, 1));
		filter: var(--preview-filter, none);
	}
	canvas {
		touch-action: pan-y;
		cursor: grab;
		opacity: 0;
		pointer-events: none;
	}
	canvas.ready {
		opacity: 1;
		pointer-events: auto;
	}
	canvas:active {
		cursor: grabbing;
	}
	.hint {
		position: absolute;
		inset: auto 60px var(--preview-hint-bottom, 17px) 15px;
		display: flex;
		align-items: center;
		gap: 5px;
		color: #bbb8c6;
		font-size: 12px;
		pointer-events: none;
	}
	.rotate { display: var(--preview-rotate-hint, flex); }
	button {
		position: absolute;
		bottom: 12px;
		right: 12px;
		width: 40px;
		height: 40px;
		background: #402d60;
		color: #f6f5fa;
		font-size: 15px;
		font-weight: 650;
		border: none;
		border-radius: var(--rounding);
		padding: 0;
		transition: background 0.16s;
	}
	button:hover {
		background: #513978;
	}
	button::after {
		content: "";
		position: absolute;
		inset: -2px;
	}
	@media (prefers-reduced-motion: no-preference) {
		img,
		canvas {
			transition: opacity 0.2s;
		}
		[aria-busy="true"] :is(img, canvas.ready) {
			opacity: 0.6;
		}
	}
</style>
