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
	const selected = $derived(network.fields.clientVersion.value() ?? version)
	const supportsMobile = $derived(selected === "2016")
	const changed = $derived(
		selected !== version ||
		(network.fields.maxPlayers.dirty() && network.fields.maxPlayers.value() !== data.maxPlayers) ||
		(supportsMobile && (network.fields.mobileEnabled.value() ?? data.mobileEnabled) !== data.mobileEnabled) ||
		(network.fields.gearsEnabled.value() ?? data.gearsEnabled) !== data.gearsEnabled
	)
</script>

<Form class="settings-form" formData={network} {changed} cancel={m.profile_cancel()} submit={m.place_save_changes()}>
	<input {...network.fields.id.as("hidden", data.id)} />
	<div class="network">
		<Select formData={network} name="clientVersion" label={m.place_client_version()}
			options={data.clientVersions} selected={version} />
		<Input formData={network} name="maxPlayers" type="number" label={m.place_server_limit()}
			defaultValue={data.maxPlayers} min="1" max="100" required />
	</div>
	<label>
		{#if supportsMobile}
			<input {...network.fields.mobileEnabled.as("checkbox", data.mobileEnabled)} />
		{:else}
			<input type="checkbox" disabled />
		{/if}
		{m.place_mobile_enabled()}
	</label>
	{#if !supportsMobile}
		<p class="help">{m.place_mobile_unsupported()}</p>
	{/if}
	<label>
		<input {...network.fields.gearsEnabled.as("checkbox", data.gearsEnabled)} />
		{m.place_gears_enabled()}
	</label>
	<p class="help">{m.place_server_warning()}</p>
</Form>

<style>
	.network { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 20px; }
	label { display: flex; width: fit-content; align-items: center; gap: 10px; font-weight: 550; cursor: pointer; }
	label:has(:disabled), input:disabled { cursor: not-allowed; color: var(--muted); }
	@media(max-width:550px) { .network { grid-template-columns: minmax(0,1fr); } }
</style>
