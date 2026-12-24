<script lang="ts">
	import Form from "#components/forms/Form.svelte"
	import Input from "#components/forms/Input.svelte"
	import Select from "#components/forms/Select.svelte"
	import { m } from "#lib/paraglide/messages.js"
	import { networkForm } from "./settings.remote.js"

	const { data }: { data: import("./$types").PageData } = $props()

	const networkFormFor = $derived(networkForm.for(data.id))
</script>

<Form formData={networkFormFor} submit=" <fa fa-save></fa> {m.place_save_changes()}">
	<input {...networkFormFor.fields.id.as("hidden", data.id)} />
	<Select
		formData={networkFormFor}
		name="clientVersion"
		label={m.place_client_version()}
		options={data.clientVersions}
		selected={data.clientVersion.toString()} />
	<Input
		formData={networkFormFor}
		name="maxPlayers"
		label={m.place_server_limit()}
		type="number"
		defaultValue={data.maxPlayers.toString()} />
</Form>
