<script lang="ts">
	import { untrack } from "svelte"
	import AdminHeading from "#components/AdminHeading.svelte"
	import SidebarShell from "#components/SidebarShell.svelte"
	import TabData from "#components/TabData.ts"
	import { formatDateTime } from "#lib/i18n.ts"
	import { m } from "#lib/paraglide/messages.js"

	const { data } = $props()

	let tabData = $state(
		untrack(() => TabData(data.url, ["Gameservers"], ["fa-server"]))
	)
</script>

<AdminHeading siteName={data.siteName} title={m.admin_gameservers()} />

<SidebarShell bind:tabData>
	{#if !data.orbiterReachable}
		<h2 class="text-center text-red-500">
			{m.admin_orbiter_unreachable()}
		</h2>
	{:else if data.gameservers.length === 0}
		<h2 class="text-center">{m.admin_no_gameservers()}</h2>
	{:else}
		<div class="overflow-x-auto">
			<table class="w-full">
				<thead>
					<tr>
						<th scope="col">{m.admin_id()}</th>
						<th scope="col">{m.admin_pid()}</th>
						<th scope="col">{m.admin_start_time()}</th>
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
