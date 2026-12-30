<script lang="ts">
	import Form from "#components/forms/Form.svelte"
	import Input from "#components/forms/Input.svelte"
	import Select from "#components/forms/Select.svelte"
	import { m } from "#lib/paraglide/messages.js"
	import type { PageData } from "./$types"
	import { networkForm } from "./settings.remote"

	const { data }: { data: PageData } = $props()
	const network = $derived(networkForm.for(data.id))
	const version = $derived(data.clientVersions.find(year => Number(year) === data.clientVersion))
</script>

<Form class="settings-form" formData={network} cancel={m.profile_cancel()} submit={m.place_save_changes()}>
	<input {...network.fields.id.as("hidden", data.id)} />
	<div class="network">
		<Select formData={network} name="clientVersion" label={m.place_client_version()}
			options={data.clientVersions} selected={version} />
		<Input formData={network} name="maxPlayers" type="number" label={m.place_server_limit()}
			defaultValue={data.maxPlayers} min="1" max="100" required />
	</div>
	<p class="help">{m.place_server_warning()}</p>
</Form>

<style>
	.network { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 20px; }
	@media(max-width:550px) { .network { grid-template-columns: minmax(0,1fr); } }
</style>
