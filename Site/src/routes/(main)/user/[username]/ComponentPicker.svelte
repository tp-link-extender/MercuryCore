<script lang="ts">
	import { m } from "#lib/paraglide/messages.js"
	import { tooltip } from "#lib/ui/tooltip.ts"
	import type { PageData } from "./$types"

	const { games, featuredGame, disabled, onpick, onlocate }: {
		games: PageData["places"]
		featuredGame?: number | null
		disabled: boolean
		onpick(id: number | null): void
		onlocate(): void
	} = $props()
	const choices = $derived(games.filter(game => !game.privateServer))
	let dialog: HTMLDialogElement
	let changing = $state(false)
	let selected = $state<number>()

	export function open(change = false): void {
		changing = change
		selected = featuredGame ?? choices[0]?.id
		dialog.showModal()
	}

	function choose(): void {
		if (disabled) return
		dialog.close()
		if (featuredGame !== undefined) onlocate()
		else onpick(choices[0]?.id ?? null)
	}

	function submit(event: SubmitEvent): void {
		event.preventDefault()
		if (!selected || disabled || selected === featuredGame) return
		dialog.close()
		onpick(selected)
	}
</script>

<button type="button" class="add" {disabled} aria-haspopup="dialog" aria-label={m.profile_add_component()} {@attach tooltip} onclick={() => open()}>
	<fa fa-plus aria-hidden="true"></fa>
</button>

<dialog bind:this={dialog} closedby="any" aria-labelledby="component-title" class="light-text" class:changing>
	<header class="flex items-center justify-between gap-2">
		<h2 id="component-title">{changing ? m.profile_featured_change() : m.profile_add_title()}</h2>
		<button type="button" class="close" aria-label={m.common_close()} onclick={() => dialog.close()}>
			<fa fa-xmark aria-hidden="true"></fa>
		</button>
	</header>
	{#if changing}
		<form onsubmit={submit}>
			<h3 id="featured-title"><fa fa-gamepad aria-hidden="true"></fa>{m.profile_featured_game()}</h3>
			<span><fa fa-table-columns aria-hidden="true"></fa> {m.profile_half_width()}</span>
			<p id="featured-hint">{m.profile_featured_hint()}</p>
			<div class="actions">
				<select aria-labelledby="featured-title" aria-describedby="featured-hint" bind:value={selected} required>
					{#each choices as game (game.id)}
						<option value={game.id}>{game.name}</option>
					{/each}
				</select>
				<button class="btn btn-primary" disabled={disabled || selected === featuredGame}>{m.profile_featured_change()}</button>
			</div>
		</form>
	{:else}
		<div class="list">
			<button class="choice" type="button" {disabled} onclick={choose}>
				<span class="circle btn btn-secondary">
					<svg width="1em" height="1em" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" fill="none" aria-hidden="true">
						<path d="M5 7q1-3 7-1 6-2 7 1t3 11q-1 4-6-2H8q-5 6-6 2 2-8 3-11M6 11h4M8 9v4M15 12h.2M18 10h.2" />
					</svg>
				</span>
				{m.profile_featured_game()}
			</button>
		</div>
	{/if}
</dialog>

<style>
	.add { display: grid; place-items: center; width: 100%; height: 96px; border: 1px dashed #8668be; border-radius: 10px; background: #211a30; color: var(--link); font-size: 19px; cursor: pointer; }
	.add:enabled:hover, .close:hover { background: #352459; color: white; }
	dialog { width: min(740px, 92vw); padding: 18px 24px 28px; background: var(--background); border: 1px solid var(--accent2); border-radius: 16px; box-shadow: 0 10px 36px #0006; }
	dialog.changing { width: min(510px, 92vw); }
	dialog::backdrop { background: rgb(0 0 0 / 65%); }
	.close { width: 40px; height: 40px; background: none; border: 0; border-radius: 9px; font-size: 20px; color: var(--muted); cursor: pointer; }
	h2 { font-size: 23px; font-weight: 600; }
	.list { display: flex; justify-content: center; flex-wrap: wrap; gap: 12px; padding: 28px 0 10px; }
	.choice { display: flex; flex-direction: column; align-items: center; gap: 13px; padding: 4px 8px; border: 0; border-radius: 12px; background: none; cursor: pointer; font-size: 17px; font-weight: 620; color: inherit; }
	.circle.btn { display: grid; place-items: center; padding: 0; width: 98px; aspect-ratio: 1; border-radius: 50%; font-size: 43px; }
	form { display: grid; grid-template-columns: minmax(0, 1fr); gap: 12px; padding-top: 18px; }
	h3 { display: flex; align-items: center; gap: 9px; font-size: 17px; font-weight: 600; }
	h3 fa, form span { color: var(--link); }
	p { padding: 0; color: var(--muted); font-size: 15px; }
	.actions { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 10px; padding-top: 8px; }
	select { width: 100%; padding-right: 36px; }
	@media (max-width: 767px) {
		dialog { padding: 14px 18px 22px; }
		h2 { font-size: 21px; }
		.circle.btn { width: 82px; font-size: 36px; }
		.actions { grid-template-columns: minmax(0, 1fr); }
	}
</style>
