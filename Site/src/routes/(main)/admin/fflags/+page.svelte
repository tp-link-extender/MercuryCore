<script lang="ts">
	import { untrack } from "svelte"
	import AdminHeading from "#components/AdminHeading.svelte"
	import Form from "#components/forms/Form.svelte"
	import FormResult from "#components/forms/FormResult.svelte"
	import Input from "#components/forms/Input.svelte"
	import SidebarShell from "#components/SidebarShell.svelte"
	import Tab from "#components/Tab.svelte"
	import TabData from "#components/TabData.ts"
	import { removeForm, setForm } from "./fflags.remote.js"

	const { data } = $props()

	let tabData = $state(
		untrack(() =>
			TabData(data.url, ["ClientAppSettings", "ClientSharedSettings"])
		)
	)
</script>

<AdminHeading siteName={data.siteName} title="FFlags" />

{#snippet flagEditor()}
	<Form formData={setForm} submit="<fa fa-save></fa> Save flag">
		<Input
			formData={setForm}
			name="name"
			label="Flag name"
			placeholder="DFFlagExample" />
		<Input
			formData={setForm}
			name="value"
			label="Value"
			placeholder="True"
			help="Saved as text, unless the flag already holds a number. Saving a flag that exists changes it." />
	</Form>

	<small class="formhelp block pb-4">
		Both client settings routes serve this list, so both tabs show the same
		flags.
	</small>
	<div class="overflow-x-auto">
		<table class="w-full">
			<thead>
				<tr>
					<th scope="col">Options</th>
					<th scope="col">Flag</th>
					<th scope="col">Value</th>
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
									Remove
								</button>
							</form>
							<FormResult result={remove.result} />
						</td>
						<td class="break-all">{name}</td>
						<td class="break-all">{value}</td>
					</tr>
				{:else}
					<tr>
						<td colspan="3"><h3 class="text-center pt-6">No flags are set. Add one above.</h3></td>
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
