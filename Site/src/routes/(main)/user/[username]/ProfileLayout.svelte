<script lang="ts">
	import { onDestroy, type Snippet, tick } from "svelte"
	import { prefersReducedMotion } from "svelte/motion"
	import { MediaQuery } from "svelte/reactivity"
	import FormIssues from "#components/forms/FormIssues.svelte"
	import { formatNumber } from "#lib/i18n.ts"
	import { m } from "#lib/paraglide/messages.js"
	import type { PageData } from "./$types"
	import ComponentPicker from "./ComponentPicker.svelte"
	import { marker } from "./drag.ts"
	import LayoutActions from "./LayoutActions.svelte"
	import { saveLayout } from "./profile.remote.ts"
	import { type BannerChange, type Destination, desktopGap, desktopLayout, desktopRows, type Layout, mobileOrder, move, occupied, type Row, type Section, setFeaturedGame, single, usesColumns } from "./profileLayout.ts"
	import SectionMove from "./SectionMove.svelte"
	import SectionTools from "./SectionTools.svelte"
	import { SectionDrag } from "./sectionDrag.svelte.ts"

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
	let menu = $state<Section>()
	let picker = $state<ComponentPicker>()
	let root: HTMLDivElement
	let highlight = $state(false)
	let timer: ReturnType<typeof setTimeout>
	const drag: SectionDrag = new SectionDrag({
		get mobile(): boolean { return mobile },
		ondrop(): void {
			if (changed) draft = preview
		},
		onlift(): void {
			highlight = false
			menu = undefined
		},
		get root(): HTMLElement { return root },
		get rows(): Row[] { return allRows },
	})
	const heights = $state<{ [key in Section]?: number }>({})
	const resolveLayout = (next: Layout): Layout => mobile ? next : desktopLayout(next, heights)
	// Keep drop indices tied to the rows measured at the start of the drag.
	const base = $derived(drag.current?.base ?? (draft ? resolveLayout(draft) : saved))
	const preview = $derived(drag.current && drag.drop ? resolveLayout(move(base, drag.current.key, drag.drop)) : base)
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

	onDestroy(() => {
		drag.destroy()
		clearTimeout(timer)
	})

	function cancel(): void {
		drag.stop()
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

	function toggle(key: Section): void {
		const hidden = layout.hidden.includes(key) ? layout.hidden.filter(item => item !== key) : [...layout.hidden, key]
		draft = { ...layout, hidden }
	}

	function handleEscape(event: KeyboardEvent): void {
		if (event.key !== "Escape" || !draft || saveLayout.pending) return
		if (event.target instanceof Element && event.target.closest("dialog, input, textarea")) return
		if (drag.current) drag.stop()
		else if (menu) menu = undefined
		else cancel()
	}
</script>

<svelte:window onkeydown={handleEscape} onresize={() => drag.stop()} onblur={() => drag.stop()} onpointermove={event => drag.update(event)} onpointerup={event => drag.end(event)} onpointercancel={() => drag.stop()} onscroll={() => drag.hover()} onpointerdown={event => {
	if (event.target instanceof Element && !event.target.closest(".move")) menu = undefined
}} />

{#snippet section(key: Section, half: boolean)}
	{const title = $derived(titles[key])}
	{const hidden = $derived(layout.hidden.includes(key))}
	{const moving = $derived(drag.lifted?.key === key)}
	{#snippet controls()}
		<div class="heading flex gap-2 items-center">
			{#if draft}
				<SectionMove section={key} {titles} rows={allRows} {mobile} {half} open={menu === key}
					ongrab={event => {
						if (!saveLayout.pending) drag.start(event, key, base)
					}}
					ontoggle={event => {
						if (!drag.suppressClick || !event.detail) menu = menu === key ? undefined : key
					}}
					onplace={to => place(key, to)} />
			{/if}
			<h2>{title}</h2>
			{#if counts[key]}<span class="count">{formatNumber(counts[key])}</span>{/if}
			{#if draft}
				<SectionTools section={key} {title} {hidden} {mobile} onhide={() => toggle(key)}
					onchange={games.some(game => !game.privateServer) ? () => picker?.open(true) : undefined}
					onremove={() => feature()} />
			{/if}
		</div>
	{/snippet}
	<section class={{ dim: hidden, half, located: highlight && key === "featuredGame", moving }}
		bind:offsetHeight={heights[key]}
		data-section={key} data-marker={moving && changed && drag.drop ? marker(drag.drop) : undefined}>
		{@render children(key, controls, !!draft, layout.featuredGame)}
	</section>
{/snippet}

{#snippet editActions()}
	<LayoutActions {layout} resolved={base} {bannerChange} {mobile} onreset={next => draft = next} onclose={cancel} />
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
		<div class={["row", { split: half }]}>
			{#each row as column, side}
				{#if column.length}
					<div class={["stack", { right: half && side === 1 }]}>
						{#each column as key (key)}{@render section(key, half)}{/each}
					</div>
				{/if}
			{/each}
		</div>
	{/each}
</div>
{#if drag.lifted}
	<div class="ghost" style:left="{drag.lifted.x + 12}px" style:top="{drag.lifted.y + 12}px"><fa fa-grip-vertical></fa>{titles[drag.lifted.key]}</div>
{/if}

<style>
	.rows, .stack, .row { display: grid; grid-template-columns: minmax(0, 1fr); gap: var(--desktop-gap); align-items: start; }
	.rows { padding-top: 26px; overflow-anchor: none; }
	.row.split { grid-template-columns: repeat(2, minmax(0, 1fr)); }
	.stack.right { grid-column: 2; }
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
		border-radius: var(--rounding);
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
	.ghost { display: flex; align-items: center; gap: 9px; position: fixed; z-index: 1200; pointer-events: none; padding: 10px 16px; background: #31244c; color: white; border: 1px solid #a981ff; border-radius: var(--rounding-md); box-shadow: 0 4px 15px #0005; }
	@media (max-width: 767px) {
		.rows { gap: 22px; padding-top: 20px; }
		h2 { font-size: 18px; }
		.heading { gap: 6px; flex-wrap: wrap; }
		.count { font-size: 13px; }
	}
</style>
