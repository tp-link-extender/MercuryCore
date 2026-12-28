<script lang="ts">
	import { tooltip } from "#lib/ui/tooltip.ts"
	import Form from "#components/forms/Form.svelte"
	import Input from "#components/forms/Input.svelte"
	import Textarea from "#components/forms/Textarea.svelte"
	import { formatNumber } from "#lib/i18n.ts"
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
	submit=" <fa fa-save></fa> {m.place_save_changes()}">
	<Input
		formData={viewFormFor}
		name="name"
		label={m.place_name_field()}
		defaultValue={data.name} />
	<Input
		formData={viewFormFor}
		name="icon"
		label={m.place_icon_label()}
		type="file"
		accept="image/*" />

	<Input
		formData={viewFormFor}
		name="thumbnail"
		label={m.place_thumbnail_label()}
		type="file"
		accept="image/*" />

	<div class="flex items-center pb-8">
		<label for="rerender-thumbnail" class="mr-4 md:mr-0 md:w-1/4">
			{m.place_thumbnail_render()}
		</label>
		<button
			id="rerender-thumbnail"
			form="place-thumbnail"
			type="submit"
			class={[
				"btn btn-secondary",
				{
					"animate-pulse": pending,
					"text-red-500": !pending && !!failure,
					"text-emerald-500": !pending && !!success && !failure,
				},
			]}
			disabled={pending}
			aria-busy={pending}
			{@attach tooltip} data-tooltip={pending ? m.common_working() : failure ?? success ?? m.place_thumbnail_render()}>
			<fa fa-rotate></fa>
			{m.place_thumbnail_rerender_button()}
		</button>
	</div>

	<hr class="grey-text pb-6" />

	<Textarea
		formData={viewFormFor}
		name="description"
		label={m.studio_description()}
		defaultValue={data.description ?? undefined}
		placeholder={m.develop_asset_description_placeholder({ maxLength: formatNumber(1000) })}
		rows={3} />
</Form>
