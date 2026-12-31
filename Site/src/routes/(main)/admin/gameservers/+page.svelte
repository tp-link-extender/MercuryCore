<script lang="ts">
	import { untrack } from "svelte"
	import AdminHeading from "#components/AdminHeading.svelte"
	import SidebarShell from "#components/SidebarShell.svelte"
	import TabData from "#components/TabData.ts"
	import Time from "#components/Time.svelte"
	import { m } from "#lib/paraglide/messages.js"
	import AdminTable from "../AdminTable.svelte"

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
		<AdminTable headings={[m.admin_id(), m.admin_pid(), m.admin_start_time()]} striped>
			{#each data.gameservers as [id, g]}
				<tr>
					<td><a href="/place/{id}">{id}</a></td>
					<td>{g.pid}</td>
					<td><Time date={g.startTime} /></td>
				</tr>
			{/each}
		</AdminTable>
	{/if}
</SidebarShell>
