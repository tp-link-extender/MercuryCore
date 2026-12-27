<script lang="ts">
	import { untrack } from "svelte"
	import AdminHeading from "#components/AdminHeading.svelte"
	import Form from "#components/forms/Form.svelte"
	import Input from "#components/forms/Input.svelte"
	import SidebarShell from "#components/SidebarShell.svelte"
	import Tab from "#components/Tab.svelte"
	import TabData from "#components/TabData.ts"
	import User from "#components/User.svelte"
	import { m } from "#lib/paraglide/messages.js"
	import { tabLabel } from "#lib/tabLabel.ts"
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

<AdminHeading siteName={data.siteName} title={m.admin_accounts()} />

<SidebarShell bind:tabData labelForTab={tabLabel}>
	<Tab bind:tabData>
		<Form {formData} submit="<fa fa-key></fa> {m.admin_change_password()}">
			<Input {formData} name="username" label={m.login_username()} />
			<Input
				{formData}
				name="_password"
				label={m.recover_reset_new_password()}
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
									image={user.banned}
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
