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

<AdminHeading siteName={data.siteName} title="Registration keys" />

<SidebarShell bind:tabData>
	<Tab bind:tabData>
		<Form {formData} submit="<fa fa-plus></fa> Create">
			<Input
				{formData}
				name="enableRegKeyCustom"
				label="Enable custom key"
				type="checkbox" />
			{#if formData.fields.enableRegKeyCustom.value()}
				<div transition:fade>
					<Input
						{formData}
						name="regKeyCustom"
						label="Custom registration key"
						help="Instead of having a randomly generated key, this allows you to set the key." />
				</div>
			{/if}
			<Input
				{formData}
				name="enableRegKeyExpiry"
				label="Enable expiry"
				type="checkbox" />
			{#if formData.fields.enableRegKeyExpiry.value()}
				<div transition:fade>
					<Input
						{formData}
						name="regKeyExpiry"
						label="Expiry date"
						type="date"
						min={tomorrow}
						required />
				</div>
			{/if}
			<Input {formData} name="regKeyUses" label="Uses" type="number" />
		</Form>
	</Tab>

	<Tab bind:tabData>
		<div class="overflow-x-auto">
			<table class="w-full">
				<thead>
					<tr>
						<th scope="col">Options</th>
						<th scope="col">Registration key</th>
						<th scope="col">Uses left</th>
						<th scope="col">Expiry</th>
						<th scope="col">Creator</th>
						<th scope="col">Created</th>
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
										Disable key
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
										<span class="text-red-500">(expired)</span>
									{/if}
								{:else}
									<em>Never</em>
								{/if}
							</td>
							<td>
								{#if regKey.creator}
									<User user={regKey.creator} full thin />
								{:else}
									<em>Nobody</em>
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
