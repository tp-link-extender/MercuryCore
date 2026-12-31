<script lang="ts">
	import Form from "#components/forms/Form.svelte"
	import Select from "#components/forms/Select.svelte"
	import { m } from "#lib/paraglide/messages.js"
	import type { PageData } from "./$types"
	import Privatelink from "./Privatelink.svelte"
	import { privacyForm, privatelinkForm } from "./settings.remote"

	const { data }: { data: PageData } = $props()
	const privacy = $derived(privacyForm.for(data.id))
	const link = $derived(privatelinkForm.for(data.id))
	const saved = $derived(data.joinsDisabled ? "closed" : data.privateServer ? "link" : "everyone")
	const selected = $derived(privacy.fields.access.value() ?? saved)
</script>

<form id="new-link" {...link}>
	<input {...link.fields.id.as("hidden", data.id)} />
</form>
<Form class="settings-form" formData={privacy} changed={selected !== saved} cancel={m.profile_cancel()} submit={m.place_save_changes()}>
	<input {...privacy.fields.id.as("hidden", data.id)} />
	<Select formData={privacy} name="access" label={m.place_access()} selected={saved}
		options={["everyone", "link", "closed"]}
		labelFor={option => option === "everyone" ? m.place_access_public() : option === "link" ? m.place_access_link() : m.place_access_closed()} />
	{#if selected === "link"}
		{#if saved === "link"}
			{#key data.privateTicket}<Privatelink {data} />{/key}
		{:else}
			<p class="help">{m.place_access_first()}</p>
		{/if}
	{/if}
</Form>
