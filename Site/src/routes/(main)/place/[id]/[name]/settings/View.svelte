<script lang="ts">
	import Form from "#components/forms/Form.svelte"
	import FormField from "#components/forms/FormField.svelte"
	import Input from "#components/forms/Input.svelte"
	import Textarea from "#components/forms/Textarea.svelte"
	import { m } from "#lib/paraglide/messages.js"
	import { failureOf, successOf } from "#lib/validate.ts"
	import { thumbnailForm, viewForm } from "./settings.remote.js"

	const { data }: { data: import("./$types").PageData } = $props()

	const viewFormFor = $derived(viewForm.for(data.id))
	const thumbnail = $derived(thumbnailForm.for(data.id))
	const pending = $derived(thumbnail.pending > 0)
	const failure = $derived(failureOf(thumbnail.result) ?? thumbnail.fields.allIssues()?.[0]?.message)
	const success = $derived(successOf(thumbnail.result))
</script>

<form id="place-thumbnail" {...thumbnail}></form>

<Form
	formData={viewFormFor}
	enctype="multipart/form-data"
	submit=" <fa fa-save></fa> Save changes">
	<Input
		formData={viewFormFor}
		name="name"
		label="Name"
		defaultValue={data.name} />
	<Input
		formData={viewFormFor}
		name="icon"
		label="Place icon"
		type="file"
		accept="image/*" />

	<Input
		formData={viewFormFor}
		name="thumbnail"
		label={m.place_thumbnail_label()}
		type="file"
		accept="image/*" />

	<FormField
		forId="rerender-thumbnail"
		label={m.place_thumbnail_render()}
		class="flex items-center gap-4 md:gap-0 pb-8"
		labelClass="md:w-1/4"
		contentClass="">
		<button
			id="rerender-thumbnail"
			form="place-thumbnail"
			type="submit"
			class="btn btn-secondary"
			class:animate-pulse={pending}
			class:text-red-500={!pending && !!failure}
			class:text-emerald-500={!pending && !!success && !failure}
			disabled={pending}
			aria-busy={pending}
			title={pending ? m.common_working() : failure ?? success ?? m.place_thumbnail_render()}>
			<fa fa-rotate></fa>
			{m.place_thumbnail_rerender_button()}
		</button>
	</FormField>

	<hr class="grey-text pb-6" />

	<Textarea
		formData={viewFormFor}
		name="description"
		label="Description"
		defaultValue={data.description ?? undefined}
		placeholder="Up to 1000 characters"
		rows={3} />
</Form>
