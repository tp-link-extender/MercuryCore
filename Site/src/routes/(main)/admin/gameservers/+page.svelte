<script lang="ts">
	import { untrack } from "svelte"
	import AdminHeading from "#components/AdminHeading.svelte"
	import SidebarShell from "#components/SidebarShell.svelte"
	import TabData from "#components/TabData.ts"
	import { formatDateTime } from "#lib/i18n.ts"

	const { data } = $props()

	let tabData = $state(
		untrack(() => TabData(data.url, ["Gameservers"], ["fa-server"]))
	)
</script>

<AdminHeading siteName={data.siteName} title="Gameservers" />

<SidebarShell bind:tabData>
	{#if !data.orbiterReachable}
		<h2 class="text-center text-red-500">
			Orbiter unreachable: gameservers cannot be listed while it does not respond.
		</h2>
	{:else if data.gameservers.length === 0}
		<h2 class="text-center">No gameservers are running.</h2>
	{:else}
		<div class="overflow-x-auto">
			<table class="w-full">
				<thead>
					<tr>
						<th scope="col">ID</th>
						<th scope="col">PID</th>
						<th scope="col">Start time</th>
					</tr>
				</thead>
				<tbody>
					{#each data.gameservers as [id, g]}
						<tr>
							<td><a href="/place/{id}">{id}</a></td>
							<td>{g.pid}</td>
							<td>{formatDateTime(g.startTime)}</td>
						</tr>
					{/each}
				</tbody>
			</table>
		</div>
	{/if}
</SidebarShell>

<style>
	tbody tr:nth-child(2n-1) {
		background: var(--darker);
	}
</style>
