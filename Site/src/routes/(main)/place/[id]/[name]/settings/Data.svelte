<script lang="ts">
	import { m } from "#lib/paraglide/messages.js"
	import Form from "#components/forms/Form.svelte"
	import Input from "#components/forms/Input.svelte"
	import { dataForm, thumbnailForm } from "./settings.remote.js"

	const { data }: { data: import("./$types").PageData } = $props()

	const dataFormFor = $derived(dataForm.for(data.id))
</script>

<Form
	formData={dataFormFor}
	enctype="multipart/form-data"
	submit=" <fa fa-save></fa> Save changes">
	<Input
		formData={dataFormFor}
		name="file"
		label="Place file"
		type="file"
		accept=".rbxl,.rbxlx" />
</Form>

<Form formData={thumbnailForm.for(data.id)} submit={m.place_thumbnail_render()}>
	<p class="grey-text pb-2">{m.place_thumbnail_hint()}</p>
</Form>
