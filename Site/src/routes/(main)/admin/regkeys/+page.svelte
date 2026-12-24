<script lang="ts">
	import { untrack } from "svelte"
	import AdminHeading from "#components/AdminHeading.svelte"
	import Form from "#components/forms/Form.svelte"
	import FormResult from "#components/forms/FormResult.svelte"
	import Input from "#components/forms/Input.svelte"
	import SidebarShell from "#components/SidebarShell.svelte"
	import Tab from "#components/Tab.svelte"
	import TabData from "#components/TabData.ts"
	import User from "#components/User.svelte"
	import fade from "#lib/fade.ts"
	import { formatDateTime } from "#lib/i18n.ts"
	import { m } from "#lib/paraglide/messages.js"
	import { tabLabel } from "#lib/tabLabel.ts"
	import { disableForm, formData } from "./regkeys.remote.js"

	const { data } = $props()

	const tomorrow = new Date(Date.now() + 86400e3).toISOString().slice(0, 10)

	let tabData = $state(
		untrack(() =>
			TabData(
				data.url,
				["Create key", "Keys"],
				["fa-key", "fa-envelopes-bulk"]
			)
		)
	)
</script>

<AdminHeading siteName={data.siteName} title={m.admin_regkeys()} />

<SidebarShell bind:tabData labelForTab={tabLabel}>
	<Tab bind:tabData>
		<Form {formData} submit="<fa fa-plus></fa> {m.nav_create()}">
			<Input
				{formData}
				name="enableRegKeyCustom"
				label={m.admin_enable_custom_key()}
				type="checkbox" />
			{#if formData.fields.enableRegKeyCustom.value()}
				<div transition:fade>
					<Input
						{formData}
						name="regKeyCustom"
						label={m.admin_custom_regkey()}
						help={m.admin_custom_regkey_help()} />
				</div>
			{/if}
			<Input
				{formData}
				name="enableRegKeyExpiry"
				label={m.admin_enable_expiry()}
				type="checkbox" />
			{#if formData.fields.enableRegKeyExpiry.value()}
				<div transition:fade>
					<Input
						{formData}
						name="regKeyExpiry"
						label={m.admin_expiry_date()}
						type="date"
						min={tomorrow}
						required />
				</div>
			{/if}
			<Input {formData} name="regKeyUses" label={m.admin_uses()} type="number" />
		</Form>
	</Tab>

	<Tab bind:tabData>
		<div class="overflow-x-auto">
			<table class="w-full">
				<thead>
					<tr>
						<th scope="col">{m.admin_options()}</th>
						<th scope="col">{m.register_regkey()}</th>
						<th scope="col">{m.admin_uses_left()}</th>
						<th scope="col">{m.admin_expiry()}</th>
						<th scope="col">{m.admin_creator()}</th>
						<th scope="col">{m.admin_created()}</th>
					</tr>
				</thead>
				<tbody>
					{#each data.regKeys as regKey (regKey.id)}
						{const disable = untrack(() => disableForm.for(regKey.id))}
						<tr>
							<td>
								<form {...disable}>
									<input
										{...disable.fields.id.as("hidden", regKey.id)} />
									<button
										class="btn btn-sm no-underline text-red-500 my-0">
										<fa fa-ban></fa>
										{m.admin_disable_key()}
									</button>
								</form>
								<FormResult result={disable.result} />
							</td>
							<td>{data.prefix}{regKey.id}</td>
							<td>{regKey.usesLeft}</td>
							<td>
								{#if regKey.expiry}
									{formatDateTime(regKey.expiry)}
									{#if new Date(regKey.expiry) <= new Date()}
										<span class="text-red-500">{m.admin_expired()}</span>
									{/if}
								{:else}
									<em>{m.admin_never()}</em>
								{/if}
							</td>
							<td>
								{#if regKey.creator}
									<User user={regKey.creator} full thin />
								{:else}
									<em>{m.transaction_nobody()}</em>
								{/if}
							</td>
							<td>
								{formatDateTime(regKey.created)}
							</td>
						</tr>
					{/each}
				</tbody>
			</table>
		</div>
	</Tab>
</SidebarShell>
