<script lang="ts">
	
	import Time from "#components/Time.svelte"
	
	import User from "#components/User.svelte"
	import { reportCategoryLabel } from "#lib/optionLabels.ts"
	import { m } from "#lib/paraglide/messages.js"
	import { reportPath } from "#lib/reportUrl.ts"
import { tooltip } from "#lib/ui/tooltip.ts"

	const {
		report
	}: {
		report: import("./$types").PageData["reports"][0]
	} = $props()

	let safeUrl = $derived(reportPath(report.url))
</script>

<div id={report.id} class="light-text p-4 max-w-180" popover="auto">
	<h1 class="text-lg">{m.admin_report_heading({ id: report.id })}</h1>
	<h2 class="text-base pt-2">{m.admin_note()}</h2>
	<span class="pl-4 py-2">
		<blockquote>{report.note}</blockquote>
	</span>

	<table>
		<tbody>
			<tr>
				<td>{m.admin_category()}</td>
				<td>{reportCategoryLabel(report.category)}</td>
			</tr>
			<tr>
				<td>{m.admin_report()}</td>
				<td class="flex flex-wrap gap-4 items-center">
					<User user={report.reporter} thin full />
					<i>{m.admin_reported()}</i>
					<User user={report.reportee} thin full />
				</td>
			</tr>
			<tr>
				<td>{m.admin_time()}</td>
				<td><Time date={report.time} /></td>
			</tr>
			<tr>
				<td>{m.admin_url()}</td>
				<td>
					{#if safeUrl}
						<a href={safeUrl}>{report.url}</a>
					{:else}
						<span {@attach tooltip} data-tooltip={m.admin_unsafe_url()}>
							{report.url}
						</span>
					{/if}
				</td>
			</tr>
		</tbody>
	</table>

	{#if report.reportee}
		<a href="/admin/moderation?report={report.id}" class="btn btn-secondary">
			{m.admin_moderate_reportee()}
		</a>
	{/if}
</div>

<style>
	blockquote {
		margin: 0;
		padding: 0.5rem 0 0.5rem 1rem;
		border-left: 0.2rem solid rgba(136, 136, 136, 0.667);
		font-style: italic;
	}

	td {
		padding: 0.25rem 0;
	}
	tr td:first-child {
		font-weight: bold;
		padding-right: 2rem;
	}
</style>
