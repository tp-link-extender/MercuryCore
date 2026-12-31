<script lang="ts">
	import { onDestroy, type Snippet, tick } from "svelte"
	import { prefersReducedMotion } from "svelte/motion"
	import { MediaQuery } from "svelte/reactivity"
	import FormIssues from "#components/forms/FormIssues.svelte"
	import { formatNumber } from "#lib/i18n.ts"
	import { m } from "#lib/paraglide/messages.js"
	import { tooltip } from "#lib/ui/tooltip.ts"
	import type { PageData } from "./$types"
	import ComponentPicker from "./ComponentPicker.svelte"
	import { animateShift, type Geometry, marker, measure, positions, target } from "./drag.ts"
	import { saveLayout } from "./profile.remote.ts"
	import { type BannerChange, canHide, canPair, type Destination, desktopGap, desktopLayout, desktopRows, type Layout, mobileOrder, move, occupied, type Row, resetOrder, rowOf, type Section, setFeaturedGame, sideOf, single, usesColumns } from "./profileLayout.ts"

	const { saved, games, titles, counts, banner, children }: {
		saved: Layout
		games: PageData["places"]
		titles: { [key in Section]: string }
		counts: { [key in Section]?: number }
		banner: Snippet<[() => void, Snippet | undefined, BannerChange | undefined, (change?: BannerChange) => void]>
		children: Snippet<[Section, Snippet, boolean, number | null | undefined]>
	} = $props()
	const narrow = new MediaQuery("(max-width: 767px)")
	const mobile = $derived(narrow.current)
	let draft = $state<Layout>()
	let bannerChange = $state<BannerChange>()
	const layout = $derived(draft ?? saved)
	const reset = $derived(resetOrder(layout, mobile))
	let menu = $state<Section>()
	let picker = $state<ComponentPicker>()
	let root: HTMLDivElement
	let highlight = $state(false)
	let timer: ReturnType<typeof setTimeout>
	let frame = 0
	let suppressClick = false
	interface Drag {
		base: Layout
		id: number
		key: Section
		startX: number
		startY: number
		x: number
		y: number
	}
	let drag = $state.raw<Drag>()
	let geometry = $state.raw<Geometry>()
	let drop = $state.raw<Destination>()
	const heights = $state<{ [key in Section]?: number }>({})
	const resolveLayout = (next: Layout): Layout => mobile ? next : desktopLayout(next, heights)
	// Keep drop indices tied to the rows measured at the start of the drag.
	const base = $derived(drag?.base ?? (draft ? resolveLayout(draft) : saved))
	const preview = $derived(drag && drop ? resolveLayout(move(base, drag.key, drop)) : base)
	const changed = $derived(preview !== base && JSON.stringify(preview) !== JSON.stringify(base))
	const allRows = $derived(mobile ? mobileOrder(base).map(key => single(key)) : base.rows)
	const rows = $derived.by((): Row[] => {
		if (mobile) return mobileOrder(preview).filter(visible).map(key => single(key))
		if (draft) return preview.rows
		const visibleRows = preview.rows.map(([left, right]): Row => [left.filter(visible), right.filter(visible)]).filter(occupied)
		return desktopRows(visibleRows, heights)
	})

	function visible(key: Section): boolean {
		return !!draft || !layout.hidden.includes(key)
	}

	function stop(): void {
		cancelAnimationFrame(frame)
		if (drag && root.hasPointerCapture(drag.id)) root.releasePointerCapture(drag.id)
		drag = undefined
		geometry = undefined
		drop = undefined
		root.style.minHeight = ""
	}

	onDestroy(() => {
		if (frame) cancelAnimationFrame(frame)
		clearTimeout(timer)
	})

	function cancel(): void {
		stop()
		menu = undefined
		highlight = false
		bannerChange = undefined
		draft = undefined
	}

	async function focusHandle(key: Section, centre = false): Promise<void> {
		await tick()
		const section = root.querySelector<HTMLElement>(`[data-section="${key}"]`)
		section?.querySelector<HTMLButtonElement>(".handle")?.focus({ preventScroll: true })
		section?.scrollIntoView({
			behavior: centre && !prefersReducedMotion.current ? "smooth" : "instant",
			block: centre ? "center" : "nearest",
		})
	}

	async function locate(): Promise<void> {
		clearTimeout(timer)
		highlight = false
		await focusHandle("featuredGame", true)
		highlight = true
		timer = setTimeout(() => highlight = false, 2200)
	}

	function feature(id?: number | null): void {
		highlight = false
		draft = resolveLayout(setFeaturedGame(base, id))
		if (id !== undefined) focusHandle("featuredGame")
	}

	function place(key: Section, to: Destination): void {
		menu = undefined
		draft = resolveLayout(move(base, key, to))
		focusHandle(key)
	}

	function shift(key: Section, index: number): void {
		const row = rowOf(allRows, key)
		const side = sideOf(allRows[row], key)
		if (mobile) place(key, { index, kind: "mobile" })
		else if (allRows[row][side].length > 1) place(key, { index, kind: "stack", row, side })
		else place(key, { index, kind: "shift" })
	}

	function keyboard(event: KeyboardEvent, key: Section, index: number, count: number, half: boolean): void {
		if (event.key === "ArrowUp" && index > 0) shift(key, index - 1)
		else if (event.key === "ArrowDown" && index < count - 1) shift(key, index + 1)
		else if (event.key === "Home") shift(key, 0)
		else if (event.key === "End") shift(key, count - 1)
		else if (half && (event.key === "ArrowLeft" || event.key === "ArrowRight"))
			place(key, { kind: "align", side: event.key === "ArrowLeft" ? 0 : 1 })
		else return
		event.preventDefault()
	}

	function toggle(key: Section): void {
		const hidden = layout.hidden.includes(key) ? layout.hidden.filter(item => item !== key) : [...layout.hidden, key]
		draft = { ...layout, hidden }
	}

	async function hover(): Promise<void> {
		if (!drag || !geometry) return
		const { x, y, key, startX } = drag
		const bounds = root.getBoundingClientRect()
		const next = target(geometry, mobile, key, x - bounds.left, y - bounds.top, x - startX)
		if (JSON.stringify(next) === JSON.stringify(drop)) return
		const before = prefersReducedMotion.current ? undefined : positions(root)
		drop = next
		await tick()
		if (before && drag && drop === next) animateShift(root, before, key)
	}

	function scroll(): void {
		if (!drag || !geometry) return
		const speed = drag.y < 64 ? -12 : drag.y > window.innerHeight - 64 ? 12 : 0
		if (speed) window.scrollBy(0, speed)
		frame = requestAnimationFrame(scroll)
	}

	function start(event: PointerEvent, key: Section): void {
		if (drag || !event.isPrimary || event.button || saveLayout.pending || !(event.currentTarget instanceof HTMLElement)) return
		suppressClick = false
		event.currentTarget.setPointerCapture(event.pointerId)
		drag = { base, id: event.pointerId, key, startX: event.clientX, startY: event.clientY, x: event.clientX, y: event.clientY }
	}

	function update(event: PointerEvent): void {
		if (!drag || drag.id !== event.pointerId) return
		const { clientX: x, clientY: y } = event
		if (!geometry) {
			if (Math.hypot(x - drag.startX, y - drag.startY) < 6) return
			suppressClick = true
			highlight = false
			menu = undefined
			root.setPointerCapture(drag.id)
			geometry = measure(root, allRows)
			root.style.minHeight = `${root.offsetHeight}px`
			frame = requestAnimationFrame(scroll)
		}
		drag = { ...drag, x, y }
		hover()
	}

	function end(event: PointerEvent): void {
		if (!drag || event.pointerId !== drag.id) return
		if (changed) draft = preview
		stop()
	}

	function handleEscape(event: KeyboardEvent): void {
		if (event.key !== "Escape" || !draft || saveLayout.pending) return
		if (event.target instanceof Element && event.target.closest("dialog, input, textarea")) return
		if (drag) stop()
		else if (menu) menu = undefined
		else cancel()
	}
</script>

<svelte:window onkeydown={handleEscape} onresize={stop} onblur={stop} onpointermove={update} onpointerup={end} onpointercancel={stop} onscroll={() => { if (geometry) hover() }} onpointerdown={event => {
	if (event.target instanceof Element && !event.target.closest(".move")) menu = undefined
}} />

{#snippet columns()}
	<svg width="18" height="18" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.9" fill="none" aria-hidden="true">
		<rect x="2.5" y="3.5" width="19" height="17" rx="2.4" /><path d="M12 4v16" />
	</svg>
{/snippet}

{#snippet section(key: Section, half: boolean)}
	{const title = $derived(titles[key])}
	{const hidden = $derived(layout.hidden.includes(key))}
	{const i = $derived(rowOf(allRows, key))}
	{const row = $derived(allRows[i])}
	{const side = $derived(sideOf(row, key))}
	{const stack = $derived(row[side])}
	{const index = $derived(stack.length > 1 ? stack.indexOf(key) : i)}
	{const count = $derived(stack.length > 1 ? stack.length : allRows.length)}
	{const moving = $derived(!!geometry && drag?.key === key)}
	{#snippet controls()}
		<div class="heading flex gap-2 items-center">
			{#if draft}
				<div class="move">
					<button class="handle" aria-label={m.profile_move({ section: title })} aria-expanded={menu === key}
						onpointerdown={event => start(event, key)} onkeydown={event => keyboard(event, key, index, count, half)}
						onclick={event => {
							if (!suppressClick || !event.detail) menu = menu === key ? undefined : key
						}}>
						<fa fa-grip-vertical></fa>
					</button>
					{#if menu === key}
						<div class="choices">
							<button disabled={index === 0} onclick={() => shift(key, index - 1)}><fa fa-chevron-up></fa>{m.profile_up()}</button>
							<button disabled={index === count - 1} onclick={() => shift(key, index + 1)}><fa fa-chevron-down></fa>{m.profile_down()}</button>
							{#if !mobile && canPair(key)}
								{#if row.flat().length > 1}
									<button onclick={() => place(key, { kind: "row", index: i })}><fa fa-arrow-up></fa>{m.profile_separate_above()}</button>
									<button onclick={() => place(key, { kind: "row", index: i + 1 })}><fa fa-arrow-down></fa>{m.profile_separate_below()}</button>
								{/if}
								{#if half}
									<button disabled={side === 0} onclick={() => place(key, { kind: "align", side: 0 })}><fa fa-chevron-left></fa>{m.profile_left()}</button>
									<button disabled={side === 1} onclick={() => place(key, { kind: "align", side: 1 })}><fa fa-chevron-right></fa>{m.profile_right()}</button>
								{/if}
								{#each allRows.flat(2).filter(peer => canPair(peer) && peer !== key && !row[side ? 0 : 1].includes(peer)) as peer (peer)}
									<button onclick={() => place(key, { kind: "pair", peer, side: 1 })}>{@render columns()}{m.profile_pair_with({ section: titles[peer] })}</button>
								{/each}
							{/if}
						</div>
					{/if}
				</div>
			{/if}
			<h2>{title}</h2>
			{#if counts[key]}<span class="count">{formatNumber(counts[key])}</span>{/if}
			{#if draft && !mobile && canPair(key)}
				<span class="indicator" role="img" aria-label={m.profile_align_hint()} {@attach tooltip}>{@render columns()}</span>
			{/if}
			{#if draft && canHide(key)}
				<button class="tool" aria-label={hidden ? m.profile_show({ section: title }) : m.profile_hide({ section: title })}
					{@attach tooltip} onclick={() => toggle(key)}>
					<fa class={hidden ? "fa-eye-slash" : "fa-eye"} aria-hidden="true"></fa>
				</button>
				{#if key === "featuredGame"}
					{#if games.some(game => !game.privateServer)}
						<button class="tool" aria-label={m.profile_featured_change()} aria-haspopup="dialog" disabled={!!saveLayout.pending}
							{@attach tooltip} onclick={() => picker?.open(true)}>
							<fa fa-pencil aria-hidden="true"></fa>
						</button>
					{/if}
					<button class="tool" aria-label={m.profile_featured_remove()} disabled={!!saveLayout.pending}
						{@attach tooltip} onclick={() => feature()}>
						<fa fa-trash aria-hidden="true"></fa>
					</button>
				{/if}
			{/if}
		</div>
	{/snippet}
	<section class:half class:dim={hidden} class:moving class:located={highlight && key === "featuredGame"}
		bind:offsetHeight={heights[key]}
		data-section={key} data-marker={moving && changed && drop ? marker(drop) : undefined}>
		{@render children(key, controls, !!draft, layout.featuredGame)}
	</section>
{/snippet}

{#snippet editActions()}
	<form class="layout-actions" enctype="multipart/form-data" {...saveLayout.enhance(async ({ submit }) => {
		if (await submit()) cancel()
	})}>
		<input {...saveLayout.fields.layout.as("hidden", JSON.stringify(base))} />
		{#if bannerChange?.kind === "upload"}
			<input hidden type="file" name={saveLayout.fields.banner.as("file").name} files={bannerChange.files} />
		{:else if bannerChange}
			<input {...saveLayout.fields.place.as("hidden", bannerChange.kind === "place" ? String(bannerChange.id) : "default")} />
		{/if}
		{#if mobile}
			<div class="mobile-order">
				<strong>{m.profile_mobile_layout()}</strong>
				{#if !layout.mobile}<span>{m.profile_follows_desktop()}</span>{/if}
			</div>
		{/if}
		{#if !mobile || layout.mobile}
			<button type="button" class="reset" aria-label={mobile ? m.profile_sync() : m.profile_reset()}
				{@attach tooltip} disabled={!!saveLayout.pending || reset === layout} onclick={() => draft = reset}>
				<svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
					<path d="M3 4v6h6 M3 10a9 9 0 1 1 2 8" />
				</svg>
				{#if mobile}{m.profile_sync()}{/if}
			</button>
		{/if}
		<button type="button" class="btn btn-cancel btn-tertiary" disabled={!!saveLayout.pending} onclick={cancel}>{m.profile_cancel()}</button>
		<button type="submit" class="btn btn-primary" disabled={!!saveLayout.pending}>{m.account_save_changes()}</button>
	</form>
{/snippet}

{@render banner(() => draft ??= saved, draft ? editActions : undefined, bannerChange, change => bannerChange = change)}

{#if draft}
	<FormIssues formData={saveLayout} class="pt-4" />
	<div class="pt-5">
		<ComponentPicker bind:this={picker} {games} featuredGame={layout.featuredGame} disabled={!!saveLayout.pending}
			onpick={feature} onlocate={locate} />
	</div>
{/if}

<div class="rows" bind:this={root} style:--desktop-gap="{desktopGap}px">
	{#each rows as row (row.flat()[0])}
		{const half = $derived(!mobile && usesColumns(row))}
		<div class="row" class:split={half}>
			{#each row as column, side}
				{#if column.length}
					<div class="stack" class:right={half && side === 1}>
						{#each column as key (key)}{@render section(key, half)}{/each}
					</div>
				{/if}
			{/each}
		</div>
	{/each}
</div>
{#if geometry && drag}
	<div class="ghost" style:left="{drag.x + 12}px" style:top="{drag.y + 12}px"><fa fa-grip-vertical></fa>{titles[drag.key]}</div>
{/if}

<style>
	.rows, .stack, .row { display: grid; grid-template-columns: minmax(0, 1fr); gap: var(--desktop-gap); align-items: start; }
	.rows { padding-top: 26px; overflow-anchor: none; }
	.row.split { grid-template-columns: repeat(2, minmax(0, 1fr)); }
	.stack.right { grid-column: 2; }
	.layout-actions { display: flex; align-items: center; gap: 9px; width: 100%; }
	.layout-actions .btn { white-space: nowrap; }
	.reset { display: grid; place-items: center; width: 42px; height: 42px; flex: none; color: var(--link); background: none; border: 0; border-radius: 8px; cursor: pointer; }
	.reset:enabled:hover { background: #262033; }
	.reset:disabled { opacity: .45; cursor: default; }
	section { min-width: 0; position: relative; }
	.dim { opacity: .55; }
	.moving { opacity: .4; pointer-events: none; }
	.moving[data-marker] { opacity: 1; }
	.moving[data-marker] > :global(*) { opacity: .4; }
	[data-marker]::after { content: ""; position: absolute; pointer-events: none; background: #b18aff; border-radius: 3px; box-shadow: 0 0 8px #985dff88; }
	[data-marker=above]::after { inset: -12px 0 auto; height: 3px; }
	[data-marker=left]::after { inset: 0 auto 0 -8px; width: 3px; }
	[data-marker=right]::after { inset: 0 -8px 0 auto; width: 3px; }
	.located {
		border-radius: 4px;
		outline: 4px solid #b491ff;
		outline-offset: 10px;
		background-color: #9c6aff20;
		box-shadow: 0 0 0 10px #9c6aff20, 0 0 24px 6px #8842ff32;
	}
	@media (prefers-reduced-motion: no-preference) {
		.located { animation: fade-highlight 450ms 1750ms ease-out forwards; }
	}
	@keyframes fade-highlight {
		to { outline-color: transparent; background-color: transparent; box-shadow: 0 0 0 10px transparent, 0 0 24px 6px transparent; }
	}
	.heading { min-height: 32px; }
	h2 { font-size: 20px; font-weight: 650; letter-spacing: -.45px; }
	.count { color: var(--muted); font-size: 15px; }
	.indicator { display: grid; place-items: center; width: 22px; height: 28px; color: var(--link); }
	.move { position: relative; }
	.handle, .tool, .choices button { border: 0; padding: 0; background: none; color: var(--light-text); cursor: pointer; }
	.handle, .tool { display: grid; place-items: center; position: relative; width: 29px; height: 34px; flex: none; }
	.handle { background: #251e35; color: #c7adff; border-radius: 7px; touch-action: none; user-select: none; cursor: grab; }
	.handle:is(:hover, :focus-visible, [aria-expanded=true]) { background: #422c6a; color: white; }
	.handle:active { cursor: grabbing; }
	.tool { color: var(--muted); }
	.tool:hover { color: var(--link); }
	.handle::after, .tool::after { content: ""; position: absolute; inset: -5px -4px; }
	.choices { z-index: 10; position: absolute; top: calc(100% + 6px); display: grid; gap: 2px; background: #222126; padding: 5px; border: 1px solid #44414d; border-radius: 10px; width: max-content; min-width: 185px; max-height: min(360px, 55vh); overflow: auto; scrollbar-width: thin; box-shadow: 0 9px 25px #0008; }
	.choices button { display: flex; align-items: center; gap: 10px; height: 44px; width: 100%; padding: 0 11px; border-radius: 6px; font-size: 14px; }
	.choices button:disabled { opacity: .4; }
	.choices button:enabled:hover { background: #35303e; }
	.ghost { display: flex; align-items: center; gap: 9px; position: fixed; z-index: 1200; pointer-events: none; padding: 10px 16px; background: #31244c; color: white; border: 1px solid #a981ff; border-radius: 9px; box-shadow: 0 4px 15px #0005; }
	@media (max-width: 1023px) {
		.layout-actions .btn { flex: 1; padding-inline: 6px; }
	}
	@media (max-width: 767px) {
		.layout-actions { display: grid; grid-template-columns: 1fr 1.35fr; row-gap: 5px; }
		.mobile-order { display: flex; align-items: center; justify-content: space-between; gap: 6px; grid-column: 1 / -1; grid-row: 1; min-height: 44px; }
		.mobile-order span { font-size: 13px; color: var(--muted); }
		.reset { grid-column: 2; grid-row: 1; justify-self: end; width: auto; height: 44px; display: flex; align-items: center; gap: 6px; font-size: 14px; }
		.rows { gap: 22px; padding-top: 20px; }
		h2 { font-size: 18px; }
		.heading { gap: 6px; flex-wrap: wrap; }
		.handle, .tool { width: 32px; height: 38px; }
		.handle::after, .tool::after { inset: -3px; }
		.count { font-size: 13px; }
	}
</style>
