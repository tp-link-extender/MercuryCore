<script lang="ts">
	import { onDestroy, type Snippet } from "svelte"
	import { MediaQuery } from "svelte/reactivity"
	import FormIssues from "#components/forms/FormIssues.svelte"
	import { formatNumber } from "#lib/i18n.ts"
	import { m } from "#lib/paraglide/messages.js"
	import { tooltip } from "#lib/ui/tooltip.ts"
	import { target, type Target } from "./drag.ts"
	import { type BannerChange, canHide, canPair, type Destination, type Layout, mobileOrder, move, resetOrder, type Section } from "./profileLayout.ts"
	import { saveLayout } from "./profile.remote.ts"

	const { saved, titles, counts, banner, children }: {
		saved: Layout
		titles: { [key in Section]: string }
		counts: { [key in Section]?: number }
		banner: Snippet<[() => void, Snippet | undefined, BannerChange | undefined, (change?: BannerChange) => void]>
		children: Snippet<[Section, Snippet, boolean]>
	} = $props()
	const narrow = new MediaQuery("(max-width: 767px)")
	const mobile = $derived(narrow.current)
	let draft = $state<Layout>()
	let bannerChange = $state<BannerChange>()
	const layout = $derived(draft ?? saved)
	const reset = $derived(resetOrder(layout, mobile))
	const visible = (key: Section): boolean => !!draft || !layout.hidden.includes(key)
	const rows = $derived((mobile ? mobileOrder(layout) : layout.rows).filter(visible))
	const beside = $derived(mobile ? [] : layout.beside.filter(visible))
	let menu = $state<Section>()
	let root: HTMLDivElement
	let drag = $state<{ key: Section; x: number; y: number; drop?: Target }>()
	let frame = 0
	let suppressClick = false

	function stop(): void {
		cancelAnimationFrame(frame)
		drag = undefined
	}

	onDestroy(() => {
		if (frame) cancelAnimationFrame(frame)
	})

	function cancel(): void {
		stop()
		menu = undefined
		bannerChange = undefined
		draft = undefined
	}

	function place(key: Section, to: Destination): void {
		menu = undefined
		draft = move(layout, key, to)
	}

	function toggle(key: Section): void {
		const hidden = layout.hidden.includes(key) ? layout.hidden.filter(item => item !== key) : [...layout.hidden, key]
		draft = { ...layout, hidden }
	}

	function scroll(): void {
		if (!drag) return
		const { x, y, key } = drag
		const speed = y < 64 ? -12 : y > window.innerHeight - 64 ? 12 : 0
		if (speed) {
			window.scrollBy(0, speed)
			drag.drop = target(root, layout, mobile, key, x, y)
		}
		frame = requestAnimationFrame(scroll)
	}

	function start(event: PointerEvent, key: Section): void {
		if (!event.isPrimary || event.button || !(event.currentTarget instanceof HTMLElement)) return
		suppressClick = false
		event.currentTarget.setPointerCapture(event.pointerId)
		drag = { key, x: event.clientX, y: event.clientY }
	}

	function update(event: PointerEvent): void {
		if (!drag || !event.isPrimary) return
		const { clientX: x, clientY: y } = event
		if (!drag.drop) {
			if (Math.hypot(x - drag.x, y - drag.y) < 6) return
			suppressClick = true
			menu = undefined
			frame = requestAnimationFrame(scroll)
		}
		drag = { key: drag.key, x, y, drop: target(root, layout, mobile, drag.key, x, y) }
	}

	function end(): void {
		if (drag?.drop) place(drag.key, drag.drop)
		stop()
	}

	function escape(event: KeyboardEvent): void {
		if (event.key !== "Escape" || !draft || saveLayout.pending) return
		if (event.target instanceof Element && event.target.closest("dialog, input, textarea")) return
		if (drag) stop()
		else if (menu) menu = undefined
		else cancel()
	}
</script>

<svelte:window onkeydown={escape} onresize={stop} onpointerdown={event => {
	if (event.target instanceof Element && !event.target.closest(".move")) menu = undefined
}} />

{#snippet section(key: Section)}
	{const title = $derived(titles[key])}
	{const hidden = $derived(layout.hidden.includes(key))}
	{const lane = $derived(mobile ? "mobile" : beside.includes(key) ? "beside" : "rows")}
	{const list = $derived(lane === "beside" ? beside : rows)}
	{const index = $derived(list.indexOf(key))}
	{#snippet controls()}
		<div class="heading flex gap-2 items-center">
			{#if draft}
				<div class="move">
					<button class="handle" aria-label={m.profile_move({ section: title })} aria-expanded={menu === key}
						onpointerdown={event => start(event, key)} onpointermove={update} onpointerup={end} onpointercancel={stop}
						onclick={event => {
							if (!suppressClick || !event.detail) menu = menu === key ? undefined : key
						}}>
						<fa fa-grip-vertical></fa>
					</button>
					{#if menu === key}
						<div class="choices">
							<button disabled={index === 0} onclick={() => place(key, { lane, index: index - 1 })}>{m.profile_up()}</button>
							<button disabled={index === list.length - 1} onclick={() => place(key, { lane, index: index + 1 })}>{m.profile_down()}</button>
							{#if !mobile && (key === "avatar" || canPair(key))}
								{#each ["left", "right"] as side}
									<button onclick={() => place(key, {
										lane: key === "avatar" ? "rows" : "beside",
										index: key === "avatar" || lane === "beside" ? index : beside.length,
										avatar: (side === "left") === (key === "avatar") ? "left" : "right"
									})}>{side === "left" ? m.profile_left() : m.profile_right()}</button>
								{/each}
								{#if lane === "beside"}
									<button onclick={() => place(key, { lane: "rows", index: rows.indexOf("avatar") + 1 })}>{m.profile_full()}</button>
								{/if}
							{/if}
						</div>
					{/if}
				</div>
			{/if}
			<h2>{title}</h2>
			{#if counts[key]}<span>{formatNumber(counts[key])}</span>{/if}
			{#if draft && canHide(key)}
				<button class="eye" aria-label={hidden ? m.profile_show({ section: title }) : m.profile_hide({ section: title })}
					{@attach tooltip} onclick={() => toggle(key)}>
					<fa class={hidden ? "fa-eye-slash" : "fa-eye"}></fa>
				</button>
			{/if}
		</div>
	{/snippet}
	<section class:dim={hidden || drag?.drop && drag.key === key} data-section={key}>
		{@render children(key, controls, !!draft)}
	</section>
{/snippet}

{#snippet editActions()}
	<form class="layout-actions" enctype="multipart/form-data" {...saveLayout.enhance(async ({ submit }) => {
		if (await submit()) cancel()
	})}>
		<input {...saveLayout.fields.layout.as("hidden", JSON.stringify(layout))} />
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
		<button type="button" class="btn btn-tertiary" disabled={!!saveLayout.pending} onclick={cancel}>{m.profile_cancel()}</button>
		<button type="submit" class="btn btn-primary" disabled={!!saveLayout.pending}>{m.account_save_changes()}</button>
	</form>
{/snippet}

{@render banner(() => draft ??= saved, draft ? editActions : undefined, bannerChange, change => bannerChange = change)}

{#if draft}<FormIssues formData={saveLayout} class="pt-4" />{/if}

<div class="rows" bind:this={root}>
	{#each rows as key (key)}
		{#if key === "avatar" && !mobile}
			<div data-section="avatar" class="pair" class:right={layout.avatar === "right"}>
				{@render section(key)}
				<div class="beside">
					{#each beside as item (item)}{@render section(item)}{/each}
				</div>
			</div>
		{:else}
			{@render section(key)}
		{/if}
	{/each}
</div>
{#if drag?.drop}
	<div class="line" style={drag.drop.line}></div>
	<div class="ghost" style:left="{drag.x + 12}px" style:top="{drag.y + 12}px">{titles[drag.key]}</div>
{/if}

<style>
	.rows, .beside, .pair { display: grid; grid-template-columns: minmax(0, 1fr); gap: 30px; align-items: start; }
	.rows { padding-top: 26px; }
	.layout-actions { display: flex; align-items: center; gap: 9px; width: 100%; }
	.layout-actions .btn { white-space: nowrap; }
	.reset { display: grid; place-items: center; width: 42px; height: 42px; flex: none; color: var(--link); background: none; border: 0; border-radius: 8px; cursor: pointer; }
	.reset:enabled:hover { background: #262033; }
	.reset:disabled { opacity: .45; cursor: default; }
	.pair { grid-template-columns: 36% minmax(0, 1fr); }
	.pair.right { grid-template-columns: minmax(0, 1fr) 36%; }
	.right .beside { order: -1; }
	section { min-width: 0; position: relative; }
	.dim { opacity: .55; }
	.heading { min-height: 32px; }
	h2 { font-size: 21px; font-weight: 600; letter-spacing: -.45px; }
	.heading > span { color: var(--muted); font-size: 15px; }
	.move { position: relative; }
	.handle, .eye, .choices button { border: 0; color: white; cursor: pointer; }
	.handle, .eye { width: 30px; height: 32px; background: #30283f; border-radius: 7px; }
	.handle { background: #493178; touch-action: none; user-select: none; cursor: grab; }
	.choices { z-index: 10; position: absolute; top: 100%; background: var(--accent1); padding: 5px; border-radius: 9px; width: max-content; box-shadow: 0 5px 20px #0007; }
	.choices button { display: block; background: none; width: 100%; padding: 8px 12px; text-align: start; }
	.choices button:disabled { opacity: .5; }
	.choices button:enabled:hover, .eye:hover, .handle:hover { background: #5f42a7; }
	.line, .ghost { position: fixed; z-index: 1200; pointer-events: none; background: #a77aff; border-radius: 6px; }
	.ghost { padding: 6px 12px; background: #493178; color: white; }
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
		.heading > span { font-size: 13px; }
	}
</style>
