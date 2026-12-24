<script lang="ts">
	import { untrack } from "svelte"
	import AdminHeading from "#components/AdminHeading.svelte"
	import Form from "#components/forms/Form.svelte"
	import Input from "#components/forms/Input.svelte"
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

<AdminHeading siteName={data.siteName} title="Accounts" />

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
		<div class="overflow-x-auto">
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
		</div>
	</Tab>
</SidebarShell>

<style>
	tbody tr:nth-child(2n-1) {
		background: var(--darker);
	}
</style>
