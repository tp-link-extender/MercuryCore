<script lang="ts">
	import { headshotUrl } from "#lib/headshots.ts"
	import { tick } from "svelte"
	import FormIssues from "#components/forms/FormIssues.svelte"
	import { formatNumber } from "#lib/i18n.ts"
	import { m } from "#lib/paraglide/messages.js"
	import { tooltip } from "#lib/ui/tooltip.ts"
	import { successOf } from "#lib/validate.ts"
	import { closeForm } from "./play.remote"

	const { place, canPlay = false, compatible = true, bypassLimit = false, onJoin, manage = false, canClose = manage }: {
		place: { id: string; maxPlayers: number; serverPing: number; players: { username: string }[] }
		canClose?: boolean
		canPlay?: boolean
		compatible?: boolean
		bypassLimit?: boolean
		onJoin?: () => void
		manage?: boolean
	} = $props()

	const close = $derived(closeForm.for(place.id))
	const players = $derived(place.players)
	const online = $derived(players.length > 0 || place.serverPing > Date.now() / 1000 - 35)
	const full = $derived(!bypassLimit && place.maxPlayers > 0 && players.length >= place.maxPlayers)
	let expanded = $state(false)
	const overflow = $derived(players.length > 12)
	let confirm = $state<"one" | "all">()
	const closed = $derived(canClose && successOf(close.result))
	let closeOne = $state<HTMLButtonElement>()
	let closeAll = $state<HTMLButtonElement>()
	let cancel = $state<HTMLButtonElement>()

	async function ask(scope: "one" | "all"): Promise<void> {
		confirm = scope
		await tick()
		cancel?.focus({ preventScroll: true })
	}

	async function dismiss(): Promise<void> {
		if (!confirm || close.pending) return
		const all = confirm === "all"
		confirm = undefined
		await tick()
		const trigger = all ? closeAll : closeOne
		trigger?.focus({ preventScroll: true })
	}
</script>

<svelte:window onkeydown={event => {
	if (event.key === "Escape" && confirm && !event.defaultPrevented) dismiss()
}} />

{#snippet power()}
	<fa fa-power-off aria-hidden="true"></fa>
{/snippet}

{#if manage}
	<header>
		<h2>{m.place_active_servers()} <span>{online && !closed ? 1 : 0}</span></h2>
		{#if online && !closed && !confirm}
			<button class="btn btn-red-secondary all" bind:this={closeAll} onclick={() => ask("all")}>
				{@render power()}{m.place_close_all()}
			</button>
		{/if}
	</header>
{/if}
{#if closed}
	<p role="status">{closed}</p>
{:else if !online}
	<p class="empty">{m.place_no_server()}</p>
{:else}
	<section>
		<div class="summary">
			<strong>{m.place_server()} <span>#1</span></strong>
			<span>{m.place_currently_playing({ count: formatNumber(players.length), max: place.maxPlayers ? formatNumber(place.maxPlayers) : "∞" })}</span>
		</div>
		{#if canClose && confirm}
			<form {...close}>
				<input {...close.fields.id.as("hidden", place.id)} />
				<div>
					{confirm === "all" ? m.place_confirm_all() : m.place_confirm_close({ number: 1 })}
					{m.place_disconnect({ count: players.length })}
				</div>
				<button class="btn btn-cancel btn-tertiary" type="button" disabled={!!close.pending} bind:this={cancel} onclick={dismiss}>{m.profile_cancel()}</button>
				<button class="btn btn-danger" disabled={!!close.pending}>
					{@render power()}{confirm === "all" ? m.place_close_all() : m.place_close_server()}
				</button>
				<FormIssues formData={close} />
			</form>
		{:else if canPlay || canClose}
			<div class="actions">
				{#if canPlay}
					<button class="btn btn-secondary" disabled={!compatible || full} onclick={onJoin}>
						{#if !compatible}
							{m.place_not_compatible()}
						{:else if full}
							{m.place_server_full()}
						{:else}
							<fa fa-play aria-hidden="true"></fa>{m.place_join_server()}
						{/if}
					</button>
				{/if}
				{#if canClose}
					<button class={["btn btn-red-secondary", { power: !manage }]} bind:this={closeOne} onclick={() => ask("one")}
						aria-label={m.place_close_server()} {@attach manage ? undefined : tooltip}>
						{@render power()}{#if manage}{m.place_close_server()}{/if}
					</button>
				{/if}
			</div>
		{/if}
		{#if players.length}
			<div class="roster">
				{#each overflow && !expanded ? players.slice(0, 11) : players as player (player.username)}
					<a href="/user/{player.username}" {@attach tooltip} data-tooltip={player.username}>
						<img src={headshotUrl(player.username)} alt={player.username} loading="lazy" />
					</a>
				{/each}
				{#if overflow}
					<button class={{ expanded }} aria-expanded={expanded} onclick={() => expanded = !expanded}
						aria-label={expanded ? m.profile_show_less() : m.place_more_players({ count: players.length - 11 })}>
						{expanded ? m.profile_show_less() : `+${formatNumber(players.length - 11)}`}
					</button>
				{/if}
			</div>
		{/if}
	</section>
{/if}

<style>
	header, form { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; justify-content: space-between; }
	header { padding-block: 22px 17px; border-top: 1px solid var(--accent2); }
	h2 { font-size: 21px; font-weight: 680; letter-spacing: -.025em; }
	h2 span { font-size: 15px; font-weight: 450; padding-left: 5px; }
	span, .empty { color: var(--muted); }
	.empty { text-align: center; padding-block: 2.5em; }
	section { display: grid; align-items: center; grid-template-columns: minmax(0,1fr) auto; gap: 1em .5em; }
	.summary { display: grid; gap: .25em; font-size: .95em; }
	.summary strong { font-size: 1.25em; font-weight: 660; }
	.summary strong span { font: 500 .96em ui-monospace, Consolas, monospace; }
	.actions { display: flex; gap: 8px; }
	.btn { display: inline-flex; align-items: center; justify-content: center; gap: 8px; font-weight: 560; border-radius: var(--rounding); min-height: 44px; padding: 0 16px; }
	.btn.power { width: 44px; padding: 0; color: #ff6978; }
	.btn-red-secondary { background: #361a22; border-color: #92424e; color: #ff9eaa; }
	.btn-red-secondary.all { background: #491c26; border-color: #ac4254; color: #ffadb7; }
	.btn-red-secondary:hover { background: #54252e; }
	.btn-secondary { background: #29194a; border-color: #7544ce; color: white; min-width: 10em; }
	.btn-secondary:disabled { background: var(--accent1); color: var(--muted); border-color: transparent; }
	form { grid-column: 1/-1; background: #21191e; border-radius: var(--rounding-md); padding: 14px; justify-content: end; }
	form div { flex: 1 1 235px; }
	.roster { grid-column: 1/-1; display: grid; grid-template-columns: repeat(12,minmax(0,1fr)); gap: .68em; }
	.roster > *, img { display: block; width: 100%; aspect-ratio: 1; border-radius: 50%; }
	.roster > * { background: #242328; box-shadow: 0 0 0 1px #3c3b42; }
	.roster > a:hover { box-shadow: 0 0 0 2px var(--link); }
	.roster button { padding: 0; border: none; color: inherit; font-size: 1.1em; font-weight: 600; cursor: pointer; background: #282630; }
	.roster button:hover { background: #362b4b; }
	button.expanded { grid-column: 1/-1; justify-self: center; width: auto; aspect-ratio: auto; min-height: 44px; box-shadow: none; background: none; font-size: .96em; color: var(--link); }
	button.expanded:hover { text-decoration: underline; background: none; }
	@media(max-width:630px) {
		.roster { grid-template-columns: repeat(6,minmax(0,1fr)); }
		h2 { font-size: 18px; }
		.btn { font-size: 14px; padding-inline: 12px; min-width: 0; }
		form { gap: 7px; padding: 10px; }
		form div { flex-basis: 100%; }
	}
	@media(max-width:362px) {
		.actions { grid-column: 1/-1; }
		.actions .btn-secondary { flex: 1; }
		.all { width: 100%; }
		form .btn { padding-inline: 9px; }
	}
</style>
