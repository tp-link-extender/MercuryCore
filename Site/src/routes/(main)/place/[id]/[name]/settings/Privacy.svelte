<script lang="ts">
	import Form from "#components/forms/Form.svelte"
	import Input from "#components/forms/Input.svelte"
	import { m } from "#lib/paraglide/messages.js"
	import { privacyForm } from "./settings.remote.js"

	const { data }: { data: import("./$types").PageData } = $props()

	const privacyFormFor = $derived(privacyForm.for(data.id))
</script>

<Form formData={privacyFormFor} submit=" <fa fa-save></fa> {m.place_save_changes()}">
	<Input
		formData={privacyFormFor}
		name="privateServer"
		label={m.place_private_server()}
		type="checkbox"
		defaultValue={data.privateServer} />
</Form>
