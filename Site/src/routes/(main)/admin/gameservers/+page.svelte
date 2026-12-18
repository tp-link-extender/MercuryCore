<script lang="ts">
	
	import { untrack } from "svelte"
	import Head from "#components/Head.svelte"
	import SidebarShell from "#components/SidebarShell.svelte"
	import TabData from "#components/TabData.ts"
import { formatDateTime } from "#lib/i18n.ts"

	const { data } = $props()

	let tabData = $state(
		untrack(() => TabData(data.url, ["Gameservers"], ["fa-server"]))
	)
</script>

<Head name={data.siteName} title="Gameservers - Admin" />

<div class="ctnr max-w-240 pb-6">
	<h1>Gameservers &ndash; Admin</h1>
	<a href="/admin" class="no-underline">
		<fa fa-caret-left></fa>
		Back to panel
	</a>
</div>

<SidebarShell bind:tabData class="max-w-240">
	{#if !data.orbiterReachable}
		<p class="text-red-500">
			Orbiter unreachable: gameservers cannot be listed while it does not respond.
		</p>
	{:else if data.gameservers.length === 0}
		<p>No gameservers are running.</p>
	{:else}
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
	{/if}
</SidebarShell>

<style>
	tbody tr:nth-child(2n-1) {
		background: var(--darker);
	}
</style>
