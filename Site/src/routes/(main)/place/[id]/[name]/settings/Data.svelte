<script lang="ts">
	import Form from "#components/forms/Form.svelte"
	import Input from "#components/forms/Input.svelte"
	import { m } from "#lib/paraglide/messages.js"
	import type { PageData } from "./$types"
	import { dataForm } from "./settings.remote"

	const { data }: { data: PageData } = $props()
	const upload = $derived(dataForm.for(data.id))
</script>

<Form class="settings-form" formData={upload} enctype="multipart/form-data" cancel={m.profile_cancel()} submit={m.place_replace()}>
	<input {...upload.fields.id.as("hidden", data.id)} />
	<div class="upload fieldline">
		<fa fa-file-arrow-up aria-hidden="true"></fa>
		{upload.fields.file.value()?.name || m.place_upload()}
		<small>{m.place_formats()}</small>
		<Input formData={upload} name="file" type="file" aria-label={m.place_upload()} accept=".rbxl,.rbxlx" required />
	</div>
	<p class="help">{m.place_file_help()}</p>
</Form>

<style>
	.upload { place-items: center; padding: 30px; text-align: center; overflow-wrap: anywhere; background: #1e1d22; border: 1px dashed #68538e; border-radius: var(--rounding-md); }
	.upload fa { font-size: 28px; color: var(--link); }
</style>
