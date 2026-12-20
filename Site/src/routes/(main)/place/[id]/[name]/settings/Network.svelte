<script lang="ts">
	import Form from "#components/forms/Form.svelte"
	import Input from "#components/forms/Input.svelte"
	import Select from "#components/forms/Select.svelte"
	import { networkForm } from "./settings.remote.js"

	const { data }: { data: import("./$types").PageData } = $props()

	const networkFormFor = $derived(networkForm.for(data.id))
</script>

<Form formData={networkFormFor} submit=" <fa fa-save></fa> Save changes">
	<input {...networkFormFor.fields.id.as("hidden", data.id)} />
	<Select
		formData={networkFormFor}
		name="clientVersion"
		label="Client version"
		options={data.clientVersions}
		selected={data.clientVersion.toString()} />
	<Input
		formData={networkFormFor}
		name="maxPlayers"
		label="Server limit"
		type="number"
		defaultValue={data.maxPlayers.toString()} />
</Form>
