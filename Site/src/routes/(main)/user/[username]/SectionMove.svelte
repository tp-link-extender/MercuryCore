<script lang="ts">
	import { m } from "#lib/paraglide/messages.js"
	import ColumnsIcon from "./ColumnsIcon.svelte"
	import { canPair, type Destination, type Row, rowOf, type Section, sideOf } from "./profileLayout.ts"

	const { section, titles, rows, mobile, half, open, ongrab, ontoggle, onplace }: {
		section: Section
		titles: { [key in Section]: string }
		/** Every row of the layout, including hidden sections. */
		rows: Row[]
		mobile: boolean
		half: boolean
		open: boolean
		ongrab(event: PointerEvent): void
		ontoggle(event: MouseEvent): void
		onplace(to: Destination): void
	} = $props()
	const i = $derived(rowOf(rows, section))
	const row = $derived(rows[i])
	const side = $derived(sideOf(row, section))
	const stack = $derived(row[side])
	const index = $derived(stack.length > 1 ? stack.indexOf(section) : i)
	const count = $derived(stack.length > 1 ? stack.length : rows.length)

	function shift(to: number): void {
		if (mobile) onplace({ index: to, kind: "mobile" })
		else if (stack.length > 1) onplace({ index: to, kind: "stack", row: i, side })
		else onplace({ index: to, kind: "shift" })
	}

	function keyboard(event: KeyboardEvent): void {
		if (event.key === "ArrowUp" && index > 0) shift(index - 1)
		else if (event.key === "ArrowDown" && index < count - 1) shift(index + 1)
		else if (event.key === "Home") shift(0)
		else if (event.key === "End") shift(count - 1)
		else if (half && (event.key === "ArrowLeft" || event.key === "ArrowRight"))
			onplace({ kind: "align", side: event.key === "ArrowLeft" ? 0 : 1 })
		else return
		event.preventDefault()
	}
</script>

<div class="move">
	<button class="handle" aria-label={m.profile_move({ section: titles[section] })} aria-expanded={open}
		onpointerdown={ongrab} onkeydown={keyboard} onclick={ontoggle}>
		<fa fa-grip-vertical></fa>
	</button>
	{#if open}
		<div class="choices">
			<button disabled={index === 0} onclick={() => shift(index - 1)}><fa fa-chevron-up></fa>{m.profile_up()}</button>
			<button disabled={index === count - 1} onclick={() => shift(index + 1)}><fa fa-chevron-down></fa>{m.profile_down()}</button>
			{#if !mobile && canPair(section)}
				{#if row.flat().length > 1}
					<button onclick={() => onplace({ kind: "row", index: i })}><fa fa-arrow-up></fa>{m.profile_separate_above()}</button>
					<button onclick={() => onplace({ kind: "row", index: i + 1 })}><fa fa-arrow-down></fa>{m.profile_separate_below()}</button>
				{/if}
				{#if half}
					<button disabled={side === 0} onclick={() => onplace({ kind: "align", side: 0 })}><fa fa-chevron-left></fa>{m.profile_left()}</button>
					<button disabled={side === 1} onclick={() => onplace({ kind: "align", side: 1 })}><fa fa-chevron-right></fa>{m.profile_right()}</button>
				{/if}
				{#each rows.flat(2).filter(peer => canPair(peer) && peer !== section && !row[side ? 0 : 1].includes(peer)) as peer (peer)}
					<button onclick={() => onplace({ kind: "pair", peer, side: 1 })}><ColumnsIcon />{m.profile_pair_with({ section: titles[peer] })}</button>
				{/each}
			{/if}
		</div>
	{/if}
</div>

<style>
	.move { position: relative; }
	button { border: 0; padding: 0; background: none; color: var(--light-text); cursor: pointer; }
	.handle { display: grid; place-items: center; position: relative; width: 29px; height: 34px; flex: none; background: #251e35; color: #c7adff; border-radius: var(--rounding); touch-action: none; user-select: none; cursor: grab; }
	.handle:is(:hover, :focus-visible, [aria-expanded=true]) { background: #422c6a; color: white; }
	.handle:active { cursor: grabbing; }
	.handle::after { content: ""; position: absolute; inset: -5px -4px; }
	.choices { z-index: 10; position: absolute; top: calc(100% + 6px); display: grid; gap: 2px; background: #222126; padding: 5px; border: 1px solid #44414d; border-radius: var(--rounding-md); width: max-content; min-width: 185px; max-height: min(360px, 55vh); overflow: auto; scrollbar-width: thin; box-shadow: 0 9px 25px #0008; }
	.choices button { display: flex; align-items: center; gap: 10px; height: 44px; width: 100%; padding: 0 11px; border-radius: var(--rounding); font-size: 14px; }
	.choices button:disabled { opacity: .4; }
	.choices button:enabled:hover { background: #35303e; }
	@media (max-width: 767px) {
		.handle { width: 32px; height: 38px; }
		.handle::after { inset: -3px; }
	}
</style>
