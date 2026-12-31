<script lang="ts">
	import { untrack } from "svelte"
	import AdminHeading from "#components/AdminHeading.svelte"
	import Emphasised from "#components/Emphasised.svelte"
	import SidebarShell from "#components/SidebarShell.svelte"
	import Tab from "#components/Tab.svelte"
	import TabData from "#components/TabData.ts"
	import Time from "#components/Time.svelte"
	import User from "#components/User.svelte"
	import { renderStatusLabel, renderTypeLabel } from "#lib/optionLabels.ts"
	import { m } from "#lib/paraglide/messages.js"
	import { tabLabel } from "#lib/tabLabel.ts"
	import AdminTable from "../AdminTable.svelte"
	import StatusCount from "../StatusCount.svelte"

	const { data } = $props()

	let tabData = $state(
		untrack(() =>
			TabData(
				data.url,
				["Status", "Render queue"],
				["fa-check-circle", "fa-bars-progress"]
			)
		)
	)

	// the queue is newest first, so the current task is the newest one still being worked on rather than the newest overall
	const current = $derived(
		data.queue.find((task: { status: string }) => task.status === "Rendering") ??
			data.queue.find((task: { status: string }) => task.status === "Pending")
	)
</script>

<AdminHeading siteName={data.siteName} title={m.admin_render_queue()} />

<SidebarShell bind:tabData labelForTab={tabLabel}>
	<Tab bind:tabData>
		<div class="<lg:flex flex-col lg:grid grid-cols-2 gap-4">
			<div class="card light-text p-4">
				<h2 class="text-xl mb-0">{m.admin_render_server()}</h2>
				<small class="pb-3">
					<Emphasised
						message={data.active
							? m.admin_render_server_active()
							: m.admin_render_server_unavailable()}
						boldClass={data.active ? "text-emerald-600" : "text-red-500"} />
				</small>

				<StatusCount icon="fa-image text-emerald-600 pr-1" count={data.counts.completed} one={m.admin_renders_completed_one} many={m.admin_renders_completed_many} />
				<StatusCount icon="fa-bars-progress text-yellow-500 pr-1" count={data.counts.pending} one={m.admin_renders_pending_one} many={m.admin_renders_pending_many} />
				<StatusCount icon="fa-image-slash text-red-500 pr-1" count={data.counts.failed} one={m.admin_renders_failed_one} many={m.admin_renders_failed_many} />
			</div>
			<div class="card light-text p-4">
				<h2 class="text-xl">{m.admin_currently_rendering()}</h2>
				{#if current}
					<div class="overflow-x-auto">
						<table class="p-5 w-full bg-background rounded-2">
							<thead>
								<tr>
									<th scope="col">{m.admin_task_id()}</th>
									<th scope="col">{m.admin_render_type_title()}</th>
									<th scope="col">{m.admin_requested_title()}</th>
								</tr>
							</thead>
							<tbody>
								<tr>
									<th scope="row">{current.id}</th>
									<td>{renderTypeLabel(current.type)}</td>
									<td>
										{#if current.user}
											<User user={current.user} full thin />
										{:else if current.asset}
											{current.asset.name}
										{:else}
											{m.admin_unknown()}
										{/if}
									</td>
								</tr>
							</tbody>
						</table>
					</div>
				{:else}
					<h3 class="text-center pt-6">{m.admin_no_renders()}</h3>
				{/if}
			</div>
		</div>
	</Tab>
	<Tab bind:tabData>
		<AdminTable
			headings={[
				m.admin_task_id_lowercase(),
				m.admin_render_type(),
				m.admin_requested(),
				m.admin_status(),
				m.admin_time_started(),
				m.admin_time_completed(),
			]}
			striped
			class="light-text">
			{#each data.queue as task}
				<tr class="queued">
					<td>{task.id}</td>
					<td>{renderTypeLabel(task.type)}</td>
					{#if task.user}
						<td>
							<User user={task.user} full thin />
						</td>
					{:else if task.asset}
						<td>{task.asset.name}</td>
					{:else}
						<td>{m.admin_unknown()}</td>
					{/if}
					<td>{renderStatusLabel(task.status)}</td>
					<td>
						<Time date={task.created} />
					</td>
					<td>
						{#if task.completed}
							<Time date={task.completed} />
						{:else}
							{m.admin_not_applicable()}
						{/if}
					</td>
				</tr>
			{/each}
		</AdminTable>
	</Tab>
</SidebarShell>

<style>
	.queued td {
		height: 3rem;
	}

	.card {
		border: 1px solid var(--accent2);
	}
</style>
