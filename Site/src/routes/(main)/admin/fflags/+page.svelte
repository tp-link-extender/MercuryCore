<script lang="ts">
	import { untrack } from "svelte"
	import Form from "#components/forms/Form.svelte"
	import FormResult from "#components/forms/FormResult.svelte"
	import Input from "#components/forms/Input.svelte"
	import Head from "#components/Head.svelte"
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

<Head name={data.siteName} title="FFlags - Admin" />

<div class="ctnr max-w-280 pb-6">
	<h1>FFlags &ndash; Admin</h1>
	<a href="/admin" class="no-underline">
		<fa fa-caret-left></fa>
		Back to panel
	</a>
</div>

{#snippet flagEditor()}
	<Form formData={setForm} submit="Save flag">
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
					<td colspan="3">No flags are set. Add one above.</td>
				</tr>
			{/each}
		</tbody>
	</table>
{/snippet}

<SidebarShell bind:tabData class="max-w-280">
	<Tab bind:tabData>
		{@render flagEditor()}
	</Tab>
	<Tab bind:tabData>
		{@render flagEditor()}
	</Tab>
</SidebarShell>
