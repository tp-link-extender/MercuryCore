<script lang="ts">
	
	import { untrack } from "svelte"
	import Head from "#components/Head.svelte"
	import SidebarShell from "#components/SidebarShell.svelte"
	import TabData from "#components/TabData.ts"
	import User from "#components/User.svelte"
import { formatDateTime } from "#lib/i18n.ts"
	import Report from "./Report.svelte"

	const { data } = $props()

	let tabData = $state(
		untrack(() => TabData(data.url, ["Abuse reports"], ["fa-list"]))
	)
</script>

<Head name={data.siteName} title="Abuse reports - Admin" />

<div class="ctnr max-w-280 pb-6">
	<h1>Abuse reports &ndash; Admin</h1>
	<a href="/admin" class="no-underline">
		<fa fa-caret-left></fa>
		Back to panel
	</a>
</div>

<SidebarShell bind:tabData class="max-w-280">
	<table class="w-full">
		<thead>
			<tr>
				<th scope="col">Id</th>
				<th scope="col">Category</th>
				<th scope="col">Reporter</th>
				<th scope="col">Reportee</th>
				<th scope="col">Time</th>
			</tr>
		</thead>
		<tbody>
			{#each data.reports as report}
				<tr>
					<td class="max-w-35">
						<button
							class="btn btn-sm btn-tertiary"
							popovertarget={report.id}>
							{report.id}
						</button>
					</td>
					<td class="max-w-35">{report.category}</td>
					<td><User user={report.reporter} full thin /></td>
					<td><User user={report.reportee} full thin /></td>
					<td>{formatDateTime(report.time)}</td>
				</tr>
			{:else}
				<tr>
					<td colspan="5">No reports to review.</td>
				</tr>
			{/each}
		</tbody>
	</table>
</SidebarShell>

{#each data.reports as report}
	<Report {report} />
{/each}
