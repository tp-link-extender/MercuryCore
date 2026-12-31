<script lang="ts">
	import { untrack } from "svelte"
	import AdminHeading from "#components/AdminHeading.svelte"
	import SidebarShell from "#components/SidebarShell.svelte"
	import TabData from "#components/TabData.ts"
	import Time from "#components/Time.svelte"
	import User from "#components/User.svelte"
	import { reportCategoryLabel } from "#lib/optionLabels.ts"
	import { m } from "#lib/paraglide/messages.js"
	import AdminTable from "../AdminTable.svelte"
	import Report from "./Report.svelte"

	const { data } = $props()

	let tabData = $state(
		untrack(() => TabData(data.url, ["Abuse reports"], ["fa-list"]))
	)
</script>

<AdminHeading siteName={data.siteName} title={m.admin_abuse_reports()} />

<SidebarShell bind:tabData>
	<AdminTable
		headings={[
			m.admin_report_id(),
			m.admin_category(),
			m.admin_reporter(),
			m.admin_reportee(),
			m.admin_time(),
		]}>
		{#each data.reports as report}
			<tr>
				<td class="max-w-35">
					<button
						class="btn btn-sm btn-tertiary"
						popovertarget={report.id}>
						{report.id}
					</button>
				</td>
				<td class="max-w-35">{reportCategoryLabel(report.category)}</td>
				<td><User user={report.reporter} full thin /></td>
				<td><User user={report.reportee} full thin /></td>
				<td><Time date={report.time} /></td>
			</tr>
		{:else}
			<tr>
				<td colspan="5"><h3 class="text-center pt-6">{m.admin_no_reports()}</h3></td>
			</tr>
		{/each}
	</AdminTable>
</SidebarShell>

{#each data.reports as report}
	<Report {report} />
{/each}
