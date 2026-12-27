<script lang="ts">
	import { untrack } from "svelte"
	import Form from "#components/forms/Form.svelte"
	import Input from "#components/forms/Input.svelte"
	import Textarea from "#components/forms/Textarea.svelte"
	import Head from "#components/Head.svelte"
	import TabData from "#components/TabData.ts"
	import TabNav from "#components/TabNav.svelte"
	import { maxAssetPrice } from "#lib/assetPrice.ts"
	import types from "#lib/assetTypes.ts"
	import { assetUploadOptions } from "#lib/assetUpload.ts"
	import { formatNumber } from "#lib/i18n.ts"
	import { m } from "#lib/paraglide/messages.js"
	import { autoApproveAssets } from "#lib/permissionLevels.ts"
	import { tabLabel } from "#lib/tabLabel.ts"
	import { reuploadForm, saleForm, settingsForm } from "./settings.remote.js"

	const { data } = $props()

	let { user } = $derived(data)
	const upload = $derived(assetUploadOptions(types[data.type]))
</script>

<Head name={data.siteName} title={m.asset_settings_title({ name: data.name })} />

<div class="ctnr light-text">
	<div class="pb-4">
		<h1>{m.asset_configure({ name: data.name })}</h1>
		<a href="/catalog/{data.id}/{data.slug}" class="no-underline">
			<fa fa-caret-left></fa>
			{m.asset_back()}
		</a>
	</div>

	{#if data.type === 1 && user.permissionLevel < 3}
		<p class="grey-text">{m.catalog_settings_texture()}</p>
	{:else}
		{#key `${data.id}:${data.sale != null}`}
			{let tabData = $state(untrack(() => TabData(
				data.url,
				data.sale ? ["View", "Limited", "Data"] : ["View", "Data"],
				data.sale ? ["fa-eye", "fa-tag", "fa-database"] : ["fa-eye", "fa-database"]
			)))}
			<TabNav bind:tabData labelForTab={tabLabel} syncUrl />

			<!-- Keep each form mounted so changing tabs preserves edits and file selections. -->
			<div hidden={tabData.currentTab !== "View"} role="tabpanel">
				<Form
					formData={settingsForm}
					enctype="multipart/form-data"
					submit=" <fa fa-save></fa> {m.asset_save_changes()}">
					<input {...settingsForm.fields.id.as("hidden", String(data.id))} />
					<Input
						formData={settingsForm}
						name="name"
						label={m.asset_name()}
						defaultValue={data.name}
						placeholder={m.develop_asset_name_placeholder()} />
					<Textarea
						formData={settingsForm}
						name="description"
						label={m.studio_description()}
						defaultValue={data.description ?? undefined}
						placeholder={m.develop_asset_description_placeholder({ maxLength: formatNumber(1000) })} />
					<Input
						formData={settingsForm}
						type="number"
						name="price"
						min={0}
						max={maxAssetPrice}
						label={m.asset_price()}
						defaultValue={data.price.toString()} />
					{#if !data.limited}
						<Input
							formData={settingsForm}
							type="checkbox"
							name="forSale"
							label={m.develop_asset_for_sale()}
							defaultValue={data.forSale} />
					{/if}
				</Form>
			</div>

			{#if data.sale}
				<div hidden={tabData.currentTab !== "Limited"} role="tabpanel">
					<Form formData={saleForm} submit={m.limited_save()}>
						<input {...saleForm.fields.id.as("hidden", String(data.id))} />
						<input {...saleForm.fields.revision.as("hidden", String(data.sale.Revision))} />
						<Input formData={saleForm} name="add" type="number" min="0" defaultValue="0" label={m.limited_add()} />
						<Input
							formData={saleForm}
							type="datetime-local"
							name="deadline"
							label={m.limited_deadline()}
							defaultValue={data.sale.Deadline > Date.now() ? new Date(data.sale.Deadline).toISOString().slice(0, 16) : ""} />
						{#if data.sale.BestPrice != null}
							<p class="pb-3">{m.limited_reopen_help()}</p>
						{/if}
						<Input formData={saleForm} name="forSale" type="checkbox" label={m.develop_asset_for_sale()} defaultValue={data.sale.Available} />
					</Form>
				</div>
			{/if}

			<div hidden={tabData.currentTab !== "Data"} role="tabpanel">
				<div class="pb-4">
					<h2 class="text-xl">{m.asset_reupload_heading()}</h2>
					<p class="grey-text">
						{m.asset_reupload_description()}
						{#if data.visibility === "Moderated" && user.permissionLevel < 4}
							{m.catalog_reupload_moderated()}
						{:else if autoApproveAssets(user.permissionLevel)}
							{m.catalog_reupload_automatic()}
						{:else if data.visibility === "Pending"}
							{m.catalog_reupload_pending()}
						{:else}
							{m.catalog_reupload_review()}
						{/if}
					</p>
				</div>

				{#if data.type !== 32}
					<Form
						formData={reuploadForm}
						enctype="multipart/form-data"
						submit=" <fa fa-upload></fa> {m.asset_upload_file()}">
						<input {...reuploadForm.fields.id.as("hidden", String(data.id))} />
						<Input
							formData={reuploadForm}
							type="file"
							name="asset"
							label={m.asset_new_file()}
							accept={upload?.accept}
							help={upload?.help ?? (data.imageAssetId
								? m.develop_image_upload_help({ maxMB: formatNumber(20) })
								: m.asset_max_file_size({ maxMB: formatNumber(20) }))} />
					</Form>
				{:else}
					<p class="grey-text">{m.asset_package_reupload_unavailable()}</p>
				{/if}
			</div>
		{/key}
	{/if}
</div>
