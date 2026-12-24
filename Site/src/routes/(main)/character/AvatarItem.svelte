<script lang="ts">
	// An equippable avatar item component

	import fade from "#lib/fade.ts"
	import { m } from "#lib/paraglide/messages.js"
	import { equipForm, unequipForm } from "./character.remote"

	const {
		asset,
		bumpAvatar,
		num,
		total
	}: {
		asset: {
			iconVersion: string
			name: string
			id: number
			wearing: boolean
		}
		bumpAvatar(): void
		num: number
		total: number
	} = $props()

	const itemForm = $derived(
		(asset.wearing ? unequipForm : equipForm).for(asset.id)
	)

	// bump only once the server-side render behind equip/unequip has finished;
	// bumping on submit fetches the old avatar and caches it under the new URL
	let wasPending = false
	$effect(() => {
		const pending = itemForm.pending > 0
		if (wasPending && !pending) bumpAvatar()
		wasPending = pending
	})
</script>

<form {...itemForm} class="no-underline">
	<button
		in:fade|global={{ num, total }}
		class="card bg-a assetcard size-full p-4 cursor-pointer">
		{#if asset.wearing}
			<small
				class="top-0 end-0 absolute p-2 py-1 rounded-1.5 font-bold bg-blue-500">
				{m.asset_wearing()}
			</small>
		{/if}
		<div class="text-center w-full pb-4">
			<img
				class="w-85%"
				src="/catalog/{asset.id}/{asset.name}/icon?v={asset.iconVersion}"
				loading="lazy"
				alt={asset.name} />
		</div>
		<span class="text-base w-full">
			{asset.name}
		</span>
	</button>
</form>

<style>
	.card {
		border: 1px solid var(--accent2);
	}

	.assetcard {
		transition: 0.3s;
		&:hover {
			background: var(--darker);
		}
	}
</style>
