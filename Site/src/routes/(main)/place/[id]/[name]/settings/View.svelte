<script lang="ts">
	import Form from "#components/forms/Form.svelte"
	import FormField from "#components/forms/FormField.svelte"
	import FormIssues from "#components/forms/FormIssues.svelte"
	import Input from "#components/forms/Input.svelte"
	import SubInput from "#components/forms/SubInput.svelte"
	import Textarea from "#components/forms/Textarea.svelte"
	import { formatNumber } from "#lib/i18n.ts"
	import { m } from "#lib/paraglide/messages.js"
	import { plainIssues, successOf } from "#lib/validate.ts"
	import type { PageData } from "./$types"
	import { thumbnailForm, viewForm } from "./settings.remote"

	const { data }: { data: PageData } = $props()
	const view = $derived(viewForm.for(data.id))
	const rerender = $derived(thumbnailForm.for(data.id))
	const href = $derived(`/place/${data.id}/${data.slug}`)
	const description = $derived(view.fields.description.value() ?? data.description ?? "")
	const changed = $derived(
		(view.fields.name.value() ?? data.name) !== data.name ||
		description !== (data.description ?? "") ||
		!!view.fields.thumbnail.value()?.name ||
		!!view.fields.icon.value()?.name
	)
	const artwork = $derived([
		{ height: 720, key: "thumbnail", label: m.place_thumbnail(), size: 20, url: `${href}/thumbnail/${data.thumbnail}?v=${data.thumbnailVersion ?? ""}`, width: 1280 },
		{ height: 270, key: "icon", label: m.place_icon_label(), size: 1, url: `${href}/icon?v=${data.iconVersion ?? ""}`, width: 270 },
	] as const)

	function preview(image: HTMLImageElement, src: string, file: File | undefined, limit: number): () => void {
		const url = file?.size && file.size <= limit * 1e6 ? URL.createObjectURL(file) : undefined
		image.src = url ?? src
		return () => {
			if (url) URL.revokeObjectURL(url)
		}
	}
</script>

<form id="place-thumbnail" {...rerender}>
	<input {...rerender.fields.id.as("hidden", data.id)} />
</form>

<Form class="settings-form" formData={view} enctype="multipart/form-data" {changed} cancel={m.profile_cancel()} submit={m.place_save_changes()}>
	<input {...view.fields.id.as("hidden", data.id)} />
	<div class="art">
		{#each artwork as item (item.key)}
			<div>
				<div class="line">
					{item.label}
					{#if item.key === "thumbnail"}
						<button class="subaction" form="place-thumbnail" type="submit" disabled={!!rerender.pending}>
							<fa fa-rotate aria-hidden="true"></fa>
							{rerender.pending ? m.common_working() : m.place_thumbnail_rerender_button()}
						</button>
					{/if}
				</div>
				<FormField forId={item.key} issues={plainIssues(view.fields[item.key].issues(), item.label)}>
					<div class={["upload", { thumbnail: item.key === "thumbnail" }]}>
						<img src={item.url} alt="" {@attach image => preview(image, item.url, view.fields[item.key].value(), item.size)} />
						<span class="pen"><fa fa-pen aria-hidden="true"></fa></span>
						<SubInput disabled={false} formData={view} name={item.key} type="file" aria-label={item.label} accept="image/*" />
					</div>
				</FormField>
				<small>{m.place_resolution({ width: item.width, height: item.height, size: item.size })}</small>
			</div>
		{/each}
	</div>
	<FormIssues formData={rerender} />
	{#if successOf(rerender.result)}<p role="status" class="help">{successOf(rerender.result)}</p>{/if}
	<Input formData={view} name="name" label={m.studio_game_name()} defaultValue={data.name} required maxlength={100} />
	<Textarea formData={view} name="description" label={m.studio_description()} defaultValue={data.description ?? ""} maxlength={1000}>
		{#snippet labelSuffix()}<small>{formatNumber(description.length)} / 1000</small>{/snippet}
	</Textarea>
</Form>

<style>
	.art { display: grid; grid-template-columns: minmax(0,1.77778fr) minmax(0,1fr); gap: 24px; max-width: 554px; width: 100%; justify-self: center; }
	.art > div { display: flex; flex-direction: column; gap: 9px; }
	.art .line { min-height: 23px; font-weight: 590; }
	.upload { aspect-ratio: 1; background: #19191d; border-radius: var(--rounding-md); }
	.thumbnail { aspect-ratio: 16/9; }
	.upload img { position: absolute; width: 100%; height: 100%; object-fit: cover; border-radius: inherit; }
	.pen { display: grid; place-items: center; position: absolute; top: 9px; right: 9px; width: 34px; height: 34px; background: #21133d; border: 1px solid #7843db; border-radius: var(--rounding); }
	.upload:hover .pen { background: #492880; }
	@media(max-width:550px) {
		.art { gap: 14px; }
		.art .line { font-size: 14px; gap: 2px; }
	}
	@media(max-width:360px) { .subaction fa { display:none; } }
</style>
