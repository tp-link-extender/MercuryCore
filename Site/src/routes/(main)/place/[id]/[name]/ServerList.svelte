<script lang="ts">
	import User from "#components/User.svelte"
	import { m } from "#lib/paraglide/messages.js"
	import { successOf } from "#lib/validate.ts"
	import type { PageData } from "./$types"
	import { closeForm } from "./play.remote"

	const {
		canClose,
		id,
		maxPlayers,
		online,
		onJoin,
		players,
	}: {
		canClose: boolean
		id: string
		maxPlayers: number
		online: boolean
		onJoin(): void
		players: PageData["place"]["players"]
	} = $props()

	const closeFormFor = $derived(closeForm.for(id))
</script>

<h4>{m.place_server_list()}</h4>
<div class="card p-4 flex flex-row">
	<div class="w-1/6">
		<div class="pb-2">
			{m.place_currently_playing({ count: players.length, max: maxPlayers })}
		</div>
		<button onclick={onJoin} id="join" class="btn btn-sm btn-primary">
			<fa fa-play class="pr-2"></fa>
			{m.place_join_server()}
		</button>
		{#if canClose}
			<form {...closeFormFor} class="pt-2">
				<button id="close" class="btn btn-sm btn-red-secondary">
					{m.place_close_server()}
				</button>
			</form>
			{#if successOf(closeFormFor.result)}
				<small class="block pt-2 text-emerald-600" role="status">
					{successOf(closeFormFor.result)}
				</small>
			{/if}
		{/if}
	</div>
	<div class="w-5/6 flex gap-3 h-fit">
		{#each players as player}
			<User user={player} size="4.5rem" bg="darker" />
		{:else}
			<p class="grey-text">
				{online ? m.place_no_players() : m.place_no_server()}
			</p>
		{/each}
	</div>
</div>
