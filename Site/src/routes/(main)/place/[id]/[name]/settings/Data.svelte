<script lang="ts">
	import Form from "#components/forms/Form.svelte"
	import Input from "#components/forms/Input.svelte"
	import { m } from "#lib/paraglide/messages.js"
	import { dataForm } from "./settings.remote.js"

	const { data }: { data: import("./$types").PageData } = $props()

	const dataFormFor = $derived(dataForm.for(data.id))
</script>

<Form
	formData={dataFormFor}
	enctype="multipart/form-data"
	submit=" <fa fa-save></fa> {m.place_save_changes()}">
	<Input
		formData={dataFormFor}
		name="file"
		label={m.place_file_label()}
		type="file"
		accept=".rbxl,.rbxlx" />
</Form>
