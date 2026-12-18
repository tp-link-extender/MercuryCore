<script lang="ts">
	import { untrack } from "svelte"
	import Form from "#components/forms/Form.svelte"
	import Input from "#components/forms/Input.svelte"
	import Head from "#components/Head.svelte"
	import SidebarShell from "#components/SidebarShell.svelte"
	import Tab from "#components/Tab.svelte"
	import TabData from "#components/TabData.ts"
	import User from "#components/User.svelte"
	import { formData } from "./accounts.remote.js"

	const { data } = $props()

	let tabData = $state(
		untrack(() =>
			TabData(
				data.url,
				["Change user password", "Users"],
				["fa-key", "fa-user"]
			)
		)
	)
</script>

<Head name={data.siteName} title="Accounts - Admin" />

<div class="ctnr max-w-240 pb-6">
	<h1>Accounts &ndash; Admin</h1>
	<a href="/admin" class="no-underline">
		<fa fa-caret-left></fa>
		Back to panel
	</a>
</div>

<SidebarShell bind:tabData>
	<Tab bind:tabData>
		<Form {formData} submit="<fa fa-key></fa> Change password">
			<Input {formData} name="username" label="Username" />
			<Input
				{formData}
				name="_password"
				label="New password"
				type="password"
				placeholder={"•".repeat(20)} />
		</Form>
	</Tab>
	<Tab bind:tabData>
		<table class="w-full">
			<tbody>
				{#each data.users as user}
					<tr>
						<td>
							<User
								{user}
								full
								thin
								bg="accent"
								strikeThrough={user.moderated} />
						</td>
					</tr>
				{/each}
			</tbody>
		</table>
	</Tab>
</SidebarShell>

<style>
	tbody tr:nth-child(2n-1) {
		background: var(--darker);
	}
</style>
