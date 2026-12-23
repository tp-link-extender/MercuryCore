<script lang="ts">
	
	import { untrack } from "svelte"
	import Head from "#components/Head.svelte"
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
				["Status", "Render Queue"],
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

<Head name={data.siteName} title="Render queue - Admin" />

<div class="ctnr max-w-280 pb-6">
	<h1>Render queue &ndash; Admin</h1>
	<a href="/admin" class="no-underline">
		<fa fa-caret-left></fa>
		Back to panel
	</a>
</div>

<SidebarShell bind:tabData class="max-w-280">
	<Tab bind:tabData>
		<div class="<lg:flex flex-col lg:grid grid-cols-2 gap-4">
			<div class="card light-text p-4">
				<h2 class="text-xl mb-0">Render Server</h2>
				<small class="pb-3">
					is <b class={[data.active ? "text-emerald-600" : "text-red-500"]}>
						{data.active ? "active" : "Unavailable"}
					</b>
				</small>

				<div>
					<fa fa-image class="text-emerald-600 pr-1"></fa>
					<b>
						{data.counts.completed}
						{data.counts.completed === 1 ? "render" : "renders"}
					</b>
					Completed
				</div>
				<div>
					<fa fa-bars-progress class="text-yellow-500 pr-1"></fa>
					<b>
						{data.counts.pending}
						{data.counts.pending === 1 ? "render" : "renders"}
					</b>
					Pending
				</div>
				<div>
					<fa fa-image-slash class="text-red-500 pr-1"></fa>
					<b>
						{data.counts.failed}
						{data.counts.failed === 1 ? "render" : "renders"}
					</b>
					Failed
				</div>
			</div>
			<div class="card light-text p-4">
				<h2 class="text-xl">Currently Rendering</h2>
				{#if current}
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
				{:else}
					<p>No renders currently in progress.</p>
				{/if}
			</div>
		</div>
	</Tab>
	<Tab bind:tabData>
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
