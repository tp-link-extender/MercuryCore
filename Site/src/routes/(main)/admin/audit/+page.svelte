<script lang="ts">
	import { untrack } from "svelte"
	import AdminHeading from "#components/AdminHeading.svelte"
	import SidebarShell from "#components/SidebarShell.svelte"
	import TabData from "#components/TabData.ts"
	import User from "#components/User.svelte"
	import { formatDateTime } from "#lib/i18n.ts"

	const { data } = $props()

	let tabData = $state(
		untrack(() => TabData(data.url, ["Audit logs"], ["fa-list"]))
	)

	const colours = Object.freeze({
		Account: "text-sky-500",
		Administration: "text-red-500",
		Economy: "text-yellow-500",
		Moderation: "text-emerald-500"
	})
</script>

<AdminHeading siteName={data.siteName} title="Audit logs" />

<SidebarShell bind:tabData>
	<div class="overflow-x-auto">
		<table class="w-full">
			<thead>
				<tr>
					<th scope="col">Action</th>
					<th scope="col">Note</th>
					<th scope="col">User</th>
					<th scope="col">Time</th>
				</tr>
			</thead>
			<tbody>
				{#each data.logs as log}
					<tr>
						<td class={colours[log.action]}>{log.action}</td>
						<td>{log.note}</td>
						<td><User user={log.user} full thin /></td>
						<td>{formatDateTime(log.created)}</td>
					</tr>
				{/each}
			</tbody>
		</table>
	</div>
</SidebarShell>

<style>
	tbody tr:nth-child(2n-1) {
		background: var(--darker);
	}
</style>
