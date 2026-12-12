<script lang="ts">
	import User from "#components/User.svelte"
	import { closeForm } from "./play.remote"
	import type { PageData } from "./$types"

	const {
		canClose,
		id,
		maxPlayers,
		onJoin,
		players,
	}: {
		canClose: boolean
		id: string
		maxPlayers: number
		onJoin: () => void
		players: PageData["place"]["players"]
	} = $props()
</script>

<h4>Server list</h4>
<div class="card p-4 flex flex-row">
	<div class="w-1/6">
		<div class="pb-2">
			{players.length}/{maxPlayers} currently playing
		</div>
		<button onclick={onJoin} id="join" class="btn btn-sm btn-primary">
			Join server
		</button>
		{#if canClose}
			<form {...closeForm.for(id)} class="pt-2">
				<button id="close" class="btn btn-sm btn-red-secondary">
					Close server
				</button>
			</form>
		{/if}
	</div>
	<div class="w-5/6 flex gap-3 h-fit">
		{#each players as player}
			<User user={player} size="4.5rem" bg="darker" />
		{/each}
	</div>
</div>
