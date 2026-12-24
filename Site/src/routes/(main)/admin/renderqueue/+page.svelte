<script lang="ts">
	import { untrack } from "svelte"
	import AdminHeading from "#components/AdminHeading.svelte"
	import SidebarShell from "#components/SidebarShell.svelte"
	import Tab from "#components/Tab.svelte"
	import TabData from "#components/TabData.ts"
	import User from "#components/User.svelte"
	import { formatDateTime } from "#lib/i18n.ts"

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

{#snippet renderCount(icon: string, count: number, state: string)}
	<div>
		<fa class="{icon} pr-1"></fa>
		<b>{count} {count === 1 ? "render" : "renders"}</b>
		{state}
	</div>
{/snippet}

<AdminHeading siteName={data.siteName} title="Render queue" />

<SidebarShell bind:tabData>
	<Tab bind:tabData>
		<div class="<lg:flex flex-col lg:grid grid-cols-2 gap-4">
			<div class="card light-text p-4">
				<h2 class="text-xl mb-0">Render server</h2>
				<small class="pb-3">
					is <b class={[data.active ? "text-emerald-600" : "text-red-500"]}>
						{data.active ? "active" : "Unavailable"}
					</b>
				</small>

				{@render renderCount("fa-image text-emerald-600", data.counts.completed, "Completed")}
				{@render renderCount("fa-bars-progress text-yellow-500", data.counts.pending, "Pending")}
				{@render renderCount("fa-image-slash text-red-500", data.counts.failed, "Failed")}
			</div>
			<div class="card light-text p-4">
				<h2 class="text-xl">Currently rendering</h2>
				{#if current}
					<div class="overflow-x-auto">
						<table class="p-5 w-full bg-background rounded-2">
							<thead>
								<tr>
									<th scope="col">Task ID</th>
									<th scope="col">Render Type</th>
									<th scope="col">User/Asset Requested</th>
								</tr>
							</thead>
							<tbody>
								<tr>
									<th scope="row">{current.id}</th>
									<td>{current.type}</td>
									<td>
										{#if current.user}
											<User user={current.user} full thin />
										{:else if current.asset}
											{current.asset.name}
										{:else}
											Unknown
										{/if}
									</td>
								</tr>
							</tbody>
						</table>
					</div>
				{:else}
					<h3 class="text-center pt-6">No renders currently in progress.</h3>
				{/if}
			</div>
		</div>
	</Tab>
	<Tab bind:tabData>
		<div class="overflow-x-auto">
			<table id="rendertable" class="w-full light-text">
				<thead>
					<tr>
						<th scope="col">Task id</th>
						<th scope="col">Render type</th>
						<th scope="col">User/Asset requested</th>
						<th scope="col">Status</th>
						<th scope="col">Time started</th>
						<th scope="col">Time completed</th>
					</tr>
				</thead>
				<tbody>
					{#each data.queue as task}
						<tr>
							<td>{task.id}</td>
							<td>{task.type}</td>
							{#if task.user}
								<td>
									<User user={task.user} full thin />
								</td>
							{:else if task.asset}
								<td>{task.asset.name}</td>
							{:else}
								<td>Unknown</td>
							{/if}
							<td>{task.status}</td>
							<td>
								{formatDateTime(task.created)}
							</td>
							<td>
								{task.completed
									? formatDateTime(task.completed)
									: "N/A"}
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
