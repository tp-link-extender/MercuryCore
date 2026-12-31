<script lang="ts">
	import type { Snippet } from "svelte"
	import { prefersReducedMotion } from "svelte/motion"
	import { m } from "#lib/paraglide/messages.js"

	const {
		title, count, href, action, children, controls, expandable = false, forum = false
	}: {
		title: string
		count?: string
		href?: string
		action?: string
		children: Snippet
		controls?: Snippet
		expandable?: boolean
		forum?: boolean
	} = $props()

	const id = $props.id()
	let track: HTMLDivElement
	let expanded = $state(false)
	let atStart = $state(true)
	let atEnd = $state(true)

	function measure(): void {
		atStart = track.scrollLeft <= 1
		atEnd = track.scrollLeft + track.clientWidth >= track.scrollWidth - 1
	}

	function observe(node: HTMLDivElement): () => void {
		const observer = new ResizeObserver(measure)
		observer.observe(node)
		if (node.firstElementChild) observer.observe(node.firstElementChild)
		return () => observer.disconnect()
	}

	function move(direction: 1 | -1): void {
		const offsets = Array.from(track.children, item => (item as HTMLElement).offsetLeft)
		const left = direction === 1
			? offsets.find(x => x > track.scrollLeft + 2) ?? track.scrollWidth
			: offsets.findLast(x => x < track.scrollLeft - 2) ?? 0
		track.scrollTo({ behavior: prefersReducedMotion.current ? "instant" : "smooth", left })
		measure()
	}

	// Touch and trackpad scrolling are native. Only take over a mouse gesture once it becomes a drag.
	function drag(node: HTMLDivElement): () => void {
		let origin = 0
		let start = 0
		let pointer: number | undefined
		let dragging = false
		const events = new AbortController()
		const { signal } = events

		node.addEventListener("pointerdown", event => {
			dragging = false
			if (event.target instanceof Element && event.target.closest("dialog, [popover]")) return
			if (event.pointerType !== "mouse" || event.button !== 0 || node.scrollWidth <= node.clientWidth) return
			pointer = event.pointerId
			origin = event.clientX
			start = node.scrollLeft
		}, { signal })
		node.addEventListener("pointermove", event => {
			if (event.pointerId !== pointer || event.buttons !== 1) return
			const distance = origin - event.clientX
			if (!dragging && Math.abs(distance) < 5) return
			dragging = true
			node.setPointerCapture(event.pointerId)
			node.classList.add("dragging")
			node.scrollLeft = start + distance
		}, { signal })
		function end(): void {
			pointer = undefined
			node.classList.remove("dragging")
		}
		node.addEventListener("pointerleave", end, { signal })
		node.addEventListener("pointerup", end, { signal })
		node.addEventListener("pointercancel", end, { signal })
		node.addEventListener("dragstart", event => event.preventDefault(), { signal })
		node.addEventListener("click", event => {
			if (dragging && event.detail > 0) {
				event.preventDefault()
				event.stopPropagation()
			}
		}, { capture: true, signal })
		return () => events.abort()
	}
</script>

<div class={["carousel", { forum }]}>
	<header class="flex items-center justify-between gap-2">
		<div class="flex items-center gap-2">
			{#if controls}{@render controls()}{:else}<h2>{title}{#if count}<span>{count}</span>{/if}</h2>{/if}
		</div>
		<div class="actions flex items-center">
			{#if href}
				<a {href}>{action} <fa class="fa-chevron-right" aria-hidden="true"></fa></a>
			{:else if expandable}
				<button class="expand" aria-controls={id} aria-expanded={expanded} onclick={() => expanded = !expanded}>
					{expanded ? m.profile_show_less() : m.account_see_all()}
					<fa class={expanded ? "fa-chevron-up" : "fa-chevron-right"} aria-hidden="true"></fa>
				</button>
			{/if}
			{#if !expanded && !(atStart && atEnd)}
				<div class="flex gap-1">
					<button disabled={atStart} aria-controls={id} aria-label={m.home_previous({ section: title })} onclick={() => move(-1)}>
						<fa class="fa-chevron-left" aria-hidden="true"></fa>
					</button>
					<button disabled={atEnd} aria-controls={id} aria-label={m.home_next({ section: title })} onclick={() => move(1)}>
						<fa class="fa-chevron-right" aria-hidden="true"></fa>
					</button>
				</div>
			{/if}
		</div>
	</header>
	<div {id} class={["track", { expanded, fade: !expanded && !atEnd }]} bind:this={track} onscroll={measure} {@attach observe} {@attach drag}>
		{@render children()}
	</div>
</div>

<style>
	.carousel {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: 14px;
	}
	header { min-height: 32px; }
	h2 span { color: var(--muted); padding-left: 8px; font-size: .78em; font-weight: 450; }
	.actions { gap: 14px; }
	.expand { background: none; border: 0; cursor: pointer; padding: 0; }
	a, .expand { color: var(--link); font-size: 14px; text-decoration: none; }
	a:hover, .expand:hover { text-decoration: underline; }
	a fa, .expand fa { font-size: 10px; padding-left: 4px; }
	button:not(.expand) {
		background: var(--accent1);
		border: 1px solid var(--accent2);
		color: var(--light-text);
		border-radius: 50%;
		width: 32px;
		height: 32px;
		cursor: pointer;
		font-size: 12px;
	}
	button:disabled { opacity: .4; cursor: default; }
	button:not(.expand):enabled:hover { background: var(--accent2); }
	.track {
		position: relative;
		display: flex;
		gap: var(--track-gap, 12px);
		overflow-x: auto;
		scroll-snap-type: x mandatory;
		overscroll-behavior-x: contain;
		scrollbar-width: none;
	}
	.track > :global(*) { scroll-snap-align: start; flex-shrink: 0; }
	.track.expanded { flex-wrap: wrap; scroll-snap-type: none; }
	.track.fade { mask-image: linear-gradient(to right, black calc(100% - var(--fade, 28px)), transparent); }
	.track :global(:focus-visible) { outline-offset: -3px; }
	.track:global(.dragging) { scroll-snap-type: none; user-select: none; cursor: grabbing; }
	@media (min-width: 1024px) {
		.forum .track { display: grid; gap: 0; background: var(--panel); border-radius: var(--rounding-lg); }
	}
	@media (max-width: 1023px) {
		.carousel { gap: 10px; }
		.actions { gap: 9px; }
		a, .expand { font-size: 12px; }
		button:not(.expand) { width: 30px; height: 30px; }
	}
	@media (max-width: 360px) {
		header { flex-wrap: wrap; }
		header h2 { font-size: 16px; }
		.actions { gap: 5px; }
		a, .expand { font-size: 11px; }
		button:not(.expand) { width: 27px; height: 27px; }
		a fa, .expand fa { display: none; }
	}
</style>
