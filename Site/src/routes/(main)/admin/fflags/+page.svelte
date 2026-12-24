<script lang="ts">
	import { untrack } from "svelte"
	import AdminHeading from "#components/AdminHeading.svelte"
	import Form from "#components/forms/Form.svelte"
	import FormResult from "#components/forms/FormResult.svelte"
	import Input from "#components/forms/Input.svelte"
	import SidebarShell from "#components/SidebarShell.svelte"
	import Tab from "#components/Tab.svelte"
	import TabData from "#components/TabData.ts"
	import { m } from "#lib/paraglide/messages.js"
	import { removeForm, setForm } from "./fflags.remote.js"

	const { data } = $props()

	let tabData = $state(
		untrack(() =>
			TabData(data.url, ["ClientAppSettings", "ClientSharedSettings"])
		)
	)
</script>

<AdminHeading siteName={data.siteName} title={m.admin_fflags()} />

{#snippet flagEditor()}
	<Form formData={setForm} submit="<fa fa-save></fa> {m.admin_save_flag()}">
		<Input
			formData={setForm}
			name="name"
			label={m.admin_flag_name()}
			placeholder="DFFlagExample" />
		<Input
			formData={setForm}
			name="value"
			label={m.admin_value()}
			placeholder="True"
			help={m.admin_flag_value_help()} />
	</Form>

	<small class="formhelp block pb-4">
		{m.admin_flags_shared()}
	</small>
	<div class="overflow-x-auto">
		<table class="w-full">
			<thead>
				<tr>
					<th scope="col">{m.admin_options()}</th>
					<th scope="col">{m.admin_flag()}</th>
					<th scope="col">{m.admin_value()}</th>
				</tr>
			</thead>
			<tbody>
				{#each data.flags as [name, value] (name)}
					{const remove = untrack(() => removeForm.for(name))}
					<tr>
						<td>
							<form {...remove}>
								<input {...remove.fields.name.as("hidden", name)} />
								<button class="btn btn-sm no-underline text-red-500 my-0">
									<fa fa-trash></fa>
									{m.comment_remove()}
								</button>
							</form>
							<FormResult result={remove.result} />
						</td>
						<td class="break-all">{name}</td>
						<td class="break-all">{value}</td>
					</tr>
				{:else}
					<tr>
						<td colspan="3"><h3 class="text-center pt-6">{m.admin_no_flags()}</h3></td>
					</tr>
				{/each}
			</tbody>
		</table>
	</div>
{/snippet}

<SidebarShell bind:tabData>
	<Tab bind:tabData>
		{@render flagEditor()}
	</Tab>
	<Tab bind:tabData>
		{@render flagEditor()}
	</Tab>
</SidebarShell>
