<script lang="ts">
	import BackLink from "#components/BackLink.svelte"
	import Form from "#components/forms/Form.svelte"
	import Input from "#components/forms/Input.svelte"
	import Select from "#components/forms/Select.svelte"
	import Textarea from "#components/forms/Textarea.svelte"
	import Head from "#components/Head.svelte"
	import { maxAssetPrice } from "#lib/assetPrice.ts"
	import { assetUploadOptions } from "#lib/assetUpload.ts"
	import { formatNumber } from "#lib/i18n.ts"
	import { assetTypeNameLabel } from "#lib/optionLabels.ts"
	import { m } from "#lib/paraglide/messages.js"
	import { isClothing } from "./assetTypes"
	import { formData } from "./create.remote.js"

	const { data } = $props()

	// A non-enhanced submission omits an unchecked checkbox.
	const forSaleDefault = !formData.fields.allIssues()?.length
	const selectedType = $derived(formData.fields.type.value() ?? data.assetType ?? data.assetTypes[0])
	const upload = $derived(assetUploadOptions(selectedType))
	const fee = $derived(isClothing(selectedType) ? data.clothingPrice : 0n)
</script>

<Head name={data.siteName} title={m.develop_create_title()} />

<div class="ctnr flex flex-col gap-2">
	<BackLink href="/develop" label={m.develop_create_back()} />
	<h1>{m.develop_create_title()}</h1>
</div>

<Form
	formData={formData}
	nopad
	enctype="multipart/form-data"
	submit="<fa fa-plus></fa> {fee ? m.develop_create_paid({ price: `${data.currencySymbol}${formatNumber(fee)}` }) : m.develop_create_submit()}"
	class="ctnr pt-8 light-text">
	<Select
		formData={formData}
		options={data.assetTypes}
		labelFor={assetTypeNameLabel}
		selected={data.assetType ?? undefined}
		name="type"
		label={m.develop_asset_type()} />
	<Input
		formData={formData}
		name="name"
		label={m.develop_asset_name()}
		placeholder={m.develop_asset_name_placeholder()} />
	<Textarea
		formData={formData}
		name="description"
		label={m.develop_asset_description()}
		placeholder={m.develop_asset_description_placeholder({ maxLength: formatNumber(1000) })} />
	<Input
		formData={formData}
		name="price"
		min={0}
		max={maxAssetPrice}
		label={m.develop_asset_price()}
		type="number" />
	<Input
		formData={formData}
		type="checkbox"
		name="forSale"
		label={m.develop_asset_for_sale()}
		defaultValue={forSaleDefault} />
	<Input
		formData={formData}
		type="file"
		name="asset"
		label={m.develop_asset_file()}
		accept={upload?.accept}
		help={upload?.help ?? m.develop_image_upload_help({ maxMB: formatNumber(20) })} />
</Form>
