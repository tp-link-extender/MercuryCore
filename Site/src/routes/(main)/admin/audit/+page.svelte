<script lang="ts">
	
	import { untrack } from "svelte"
	import Head from "#components/Head.svelte"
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

<Head name={data.siteName} title="Audit logs - Admin" />

<div class="ctnr pb-6">
	<h1>Audit logs &ndash; Admin</h1>
	<a href="/admin" class="no-underline">
		<fa fa-caret-left></fa>
		Back to panel
	</a>
</div>

<SidebarShell bind:tabData class="max-w-300">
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
</SidebarShell>

<style>
	tbody tr:nth-child(2n-1) {
		background: var(--darker);
	}
</style>
