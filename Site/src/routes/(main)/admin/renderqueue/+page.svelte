<script lang="ts">
	
	import { untrack } from "svelte"
	import AdminHeading from "#components/AdminHeading.svelte"
	import SidebarShell from "#components/SidebarShell.svelte"
	import Tab from "#components/Tab.svelte"
	import TabData from "#components/TabData.ts"
import Time from "#components/Time.svelte"
	import User from "#components/User.svelte"
	import { renderStatusLabel, renderTypeLabel } from "#lib/optionLabels.ts"
	import { m } from "#lib/paraglide/messages.js"
	import { tabLabel } from "#lib/tabLabel.ts"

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

<!-- The part of the message inside its b tags is shown in bold -->
{#snippet emphasised(message: string, boldClass?: string)}
	{const [before, bold, after] = $derived(message.split(/<\/?b>/))}
	{before}<b class={boldClass}>{bold}</b>{after}
{/snippet}

{#snippet renderCount(icon: string, message: string)}
	<div>
		<fa class="{icon} pr-1"></fa>
		{@render emphasised(message)}
	</div>
{/snippet}

<AdminHeading siteName={data.siteName} title={m.admin_render_queue()} />

<SidebarShell bind:tabData labelForTab={tabLabel}>
	<Tab bind:tabData>
		<div class="<lg:flex flex-col lg:grid grid-cols-2 gap-4">
			<div class="card light-text p-4">
				<h2 class="text-xl mb-0">{m.admin_render_server()}</h2>
				<small class="pb-3">
					{@render emphasised(
						data.active
							? m.admin_render_server_active()
							: m.admin_render_server_unavailable(),
						data.active ? "text-emerald-600" : "text-red-500"
					)}
				</small>

				{@render renderCount(
					"fa-image text-emerald-600",
					data.counts.completed === 1
						? m.admin_renders_completed_one({ count: data.counts.completed })
						: m.admin_renders_completed_many({ count: data.counts.completed })
				)}
				{@render renderCount(
					"fa-bars-progress text-yellow-500",
					data.counts.pending === 1
						? m.admin_renders_pending_one({ count: data.counts.pending })
						: m.admin_renders_pending_many({ count: data.counts.pending })
				)}
				{@render renderCount(
					"fa-image-slash text-red-500",
					data.counts.failed === 1
						? m.admin_renders_failed_one({ count: data.counts.failed })
						: m.admin_renders_failed_many({ count: data.counts.failed })
				)}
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
		<div class="overflow-x-auto">
			<table id="rendertable" class="w-full light-text">
				<thead>
					<tr>
						<th scope="col">{m.admin_task_id_lowercase()}</th>
						<th scope="col">{m.admin_render_type()}</th>
						<th scope="col">{m.admin_requested()}</th>
						<th scope="col">{m.admin_status()}</th>
						<th scope="col">{m.admin_time_started()}</th>
						<th scope="col">{m.admin_time_completed()}</th>
					</tr>
				</thead>
				<tbody>
					{#each data.queue as task}
						<tr>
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
				</tbody>
			</table>
		</div>
	</Tab>
</SidebarShell>

<style>
	/* Change colour of every second row */
	#rendertable {
		& tbody tr:nth-child(2n-1) {
			background: var(--darker);
		}
		& td {
			height: 3rem;
		}
	}

	.card {
		border: 1px solid var(--accent2);
	}
</style>
