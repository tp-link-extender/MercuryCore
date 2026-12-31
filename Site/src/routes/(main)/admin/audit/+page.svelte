<script lang="ts">
	import { untrack } from "svelte"
	import AdminHeading from "#components/AdminHeading.svelte"
	import SidebarShell from "#components/SidebarShell.svelte"
	import TabData from "#components/TabData.ts"
	import Time from "#components/Time.svelte"
	import User from "#components/User.svelte"
	import { auditActionLabel } from "#lib/optionLabels.ts"
	import { m } from "#lib/paraglide/messages.js"
	import AdminTable from "../AdminTable.svelte"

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

<AdminHeading siteName={data.siteName} title={m.admin_audit_logs()} />

<SidebarShell bind:tabData>
	<AdminTable
		headings={[
			m.admin_action(),
			m.admin_note(),
			m.admin_user(),
			m.admin_time(),
		]}
		striped>
		{#each data.logs as log}
			<tr>
				<td class={colours[log.action]}>{auditActionLabel(log.action)}</td>
				<td>{log.note}</td>
				<td><User user={log.user} full thin /></td>
				<td><Time date={log.created} /></td>
			</tr>
		{/each}
	</AdminTable>
</SidebarShell>
