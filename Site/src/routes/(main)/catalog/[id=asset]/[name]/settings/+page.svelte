<script lang="ts">
	import { untrack } from "svelte"
	import Form from "#components/forms/Form.svelte"
	import FormField from "#components/forms/FormField.svelte"
	import FormIssues from "#components/forms/FormIssues.svelte"
	import Input from "#components/forms/Input.svelte"
	import SubInput from "#components/forms/SubInput.svelte"
	import Textarea from "#components/forms/Textarea.svelte"
	import Head from "#components/Head.svelte"
	import LimitedBadge from "#components/LimitedBadge.svelte"
	import RegenerateButton from "#components/RegenerateButton.svelte"
	import Tab from "#components/Tab.svelte"
	import TabData from "#components/TabData.ts"
	import TabNav from "#components/TabNav.svelte"
	import { maxAssetPrice } from "#lib/assetPrice.ts"
	import { reuploadOptions } from "#lib/assetUpload.ts"
	import { allowedTypes } from "#lib/character.ts"
	import { formatNumber } from "#lib/i18n.ts"
	import { saleVersion } from "#lib/limited.ts"
	import { m } from "#lib/paraglide/messages.js"
	import { autoApproveAssets } from "#lib/permissionLevels.ts"
	import { canRerenderAsset } from "#lib/renderTypes.ts"
	import { tabLabel } from "#lib/tabLabel.ts"
	import { plainIssues } from "#lib/validate.ts"
	import { rerenderForm } from "../comments.remote"
	import type { PageData } from "./$types"
	import { reuploadForm, saleForm, settingsForm } from "./settings.remote"
	import "#components/forms/settings.css"
	import "../itemLayout.css"

	const { data }: { data: PageData } = $props()
	const id = $derived(String(data.id))
	const href = $derived(`/catalog/${id}/${data.slug}`)
	const level = $derived(data.user.permissionLevel)
	const details = $derived(settingsForm.for(id))
	const stock = $derived(saleForm.for(id))
	const upload = $derived(reuploadForm.for(id))
	const rerender = $derived(rerenderForm.for(id))
	const description = $derived(details.fields.description.value() ?? data.description ?? "")
	const forSale = $derived(data.sale?.Available ?? data.forSale)
	const detailsChanged = $derived(
		(details.fields.name.value() ?? data.name) !== data.name ||
		description !== (data.description ?? "") ||
		(details.fields.price.dirty() && details.fields.price.value() !== data.price) ||
		(details.fields.forSale.value() ?? forSale) !== forSale
	)
	const deadline = $derived(data.sale && data.sale.Deadline > Date.now() ? new Date(data.sale.Deadline).toISOString().slice(0, 16) : "")
	const stockChanged = $derived(
		(stock.fields.add.dirty() && stock.fields.add.value() !== 0) ||
		(stock.fields.deadline.value() ?? deadline) !== deadline
	)
	const icon = $derived(rerender.result?.icon ?? `${href}/icon`)
	const formats = $derived(reuploadOptions(data))

	// Retain existing settings links while showing the same labels as game settings.
	const labelForTab = (tab: string): string =>
		tab === "View" ? m.place_details() : tab === "Data" ? m.asset_item_file() : tabLabel(tab)
</script>

<Head name={data.siteName} title={m.asset_settings_title({ name: data.name })} />

<div class="ctnr catalog-item settings-page light-text">
	<a class="back" {href}><fa fa-chevron-left aria-hidden="true"></fa>{m.asset_back()}</a>
	<header>
		<h1>{m.asset_settings_label()}</h1>
		<span>{data.name}</span>
	</header>

	{#if data.type === 1 && level < 3}
		<p class="help">{m.catalog_settings_texture()}</p>
	{:else}
		{#key `${id}:${!!data.sale}:${data.canEdit}`}
			{let tabData = $state(untrack(() => TabData(data.url, [
				"View",
				...(data.sale ? ["Limited"] : []),
				...(data.canEdit ? ["Data"] : []),
			])))}
			<TabNav bind:tabData compact {labelForTab} syncUrl />
			<Tab bind:tabData keepMounted>
				<div class="item-columns">
					<div class="preview">
						<div class="item-art">
							<img src="{icon}{icon.includes("?") ? "&" : "?"}v={data.iconVersion}" alt={data.name}
								class={{ busy: rerender.pending > 0, wearable: data.visibility === "Visible" && allowedTypes.includes(data.type) }} />
							{#if data.sale}<LimitedBadge preview />{/if}
						</div>
						{#if canRerenderAsset(level, data)}
							<form {...rerender}>
								<RegenerateButton busy={rerender.pending > 0} />
							</form>
							<FormIssues formData={rerender} />
						{/if}
					</div>
					<div>
						<Form class="settings-form details" formData={details} changed={detailsChanged} cancel={m.profile_cancel()} submit={m.asset_save_changes()}>
							<Input formData={details} name="name" label={m.asset_name()} defaultValue={data.name}
								minlength={3} maxlength={50} required readonly={!data.canEdit} />
							<Textarea formData={details} name="description" label={m.studio_description()} rows={4}
								defaultValue={data.description ?? ""} placeholder={m.asset_description_placeholder()}
								maxlength={1000} readonly={!data.canEdit}>
								{#snippet labelSuffix()}<small>{formatNumber(description.length)} / 1000</small>{/snippet}
							</Textarea>
							<FormField forId="price" label={m.asset_price()} issues={plainIssues(details.fields.price.issues(), m.asset_price())}>
								<div class="price">
									<span aria-hidden="true">{data.currencySymbol}</span>
									<SubInput formData={details} name="price" type="number" min={0} max={maxAssetPrice}
										defaultValue={data.price} required disabled={false} readonly={!data.canEdit} />
								</div>
							</FormField>
							{#if data.sale}
								<input {...details.fields.revision.as("hidden", saleVersion(data.sale))} />
							{/if}
							{#if !data.limited || data.sale}
								<label class="for-sale">
									<input {...details.fields.forSale.as("checkbox", forSale)} />
									{m.develop_asset_for_sale()}
								</label>
								{#each plainIssues(details.fields.forSale.issues()) as issue}
									<small class="text-red-500">{issue.message}</small>
								{/each}
								{#if data.sale?.BestPrice != null && details.fields.forSale.value()}
									<p class="help">{m.limited_reopen_help()}</p>
								{/if}
							{/if}
						</Form>
					</div>
				</div>
			</Tab>
			{#if data.sale}
				<Tab bind:tabData keepMounted>
					<Form class="settings-form" formData={stock} changed={stockChanged} cancel={m.profile_cancel()} submit={m.asset_save_changes()}>
						<input {...stock.fields.revision.as("hidden", saleVersion(data.sale))} />
						<div class="stock">
							<Input formData={stock} name="add" type="number" min={0} defaultValue={0} required label={m.limited_add()} />
							<Input formData={stock} name="deadline" type="datetime-local" label={m.limited_deadline()}
								defaultValue={deadline} />
						</div>
					</Form>
				</Tab>
			{/if}
			{#if data.canEdit}
				<Tab bind:tabData keepMounted>
					{#if data.type === 32}
						<p class="help pt-5">{m.asset_package_reupload_unavailable()}</p>
					{:else if data.visibility === "Moderated" && level < 4}
						<p class="help pt-5">{m.catalog_reupload_moderated()}</p>
					{:else}
						<Form class="settings-form" formData={upload} enctype="multipart/form-data" changed={!!upload.fields.asset.value()?.name}
							cancel={m.profile_cancel()} submit={m.asset_upload_file()}>
							<div class="upload fieldline file-upload">
								<fa fa-upload aria-hidden="true"></fa>
								{upload.fields.asset.value()?.name || m.asset_upload()}
								<small>{formats.help}</small>
								<Input formData={upload} name="asset" type="file" aria-label={m.asset_upload()} accept={formats.accept} required />
							</div>
							{#if !autoApproveAssets(level)}
								<p class="help">{data.visibility === "Pending" ? m.catalog_reupload_pending() : m.catalog_reupload_review()}</p>
							{/if}
						</Form>
					{/if}
				</Tab>
			{/if}
		{/key}
	{/if}
</div>

<style>
	.settings-page > header { flex-wrap: nowrap; gap: 12px; padding-block: 20px 13px; }
	h1 { flex: none; }
	header span { text-align: end; min-width: 0; }
	.item-columns { padding-block: 25px; align-items: start; }
	.preview { display: grid; gap: 12px; min-width: 0; }
	.preview img { width: 100%; height: 100%; object-fit: contain; position: absolute; }
	.preview .wearable { transform: scale(var(--preview-scale)); filter: var(--preview-filter); }
	.busy { opacity: .5; }
	.item-columns :global(.details > fieldset) { padding: 0; gap: 18px; }
	.price { position: relative; --number-input-width: initial; }
	.price span { position: absolute; inset-inline-start: 10px; top: 50%; transform: translateY(-50%); color: var(--green, #38d9a4); font-size: 18px; pointer-events: none; }
	.settings-page .price :global(input[type="number"]) {
		padding: .7rem 6px .7rem 34px;
		font-size: 14px;
		line-height: normal;
	}
	.for-sale { display: flex; align-items: center; gap: 9px; font-weight: 500; width: fit-content; cursor: pointer; }
	.stock { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 23px; }
	.stock :global(input[type="datetime-local"]) { max-width: none; }
	.settings-page .file-upload { color: var(--link); background: #19181d; }
	.settings-page .file-upload:hover { background: #211d2b; }
	.settings-page .file-upload fa { font-size: 23px; }
	@media(max-width:767px) {
		.preview { gap: 10px; }
		.settings-page > header { padding-block: 16px; }
		header span { font-size: 13px; }
		.item-columns { padding-top: 18px; }
		.item-columns :global(.details > fieldset) { gap: 14px; }
		.settings-page :global(ul.horizontal > .item) { flex: none; }
		.settings-page :global(ul.horizontal > .item > .horizontal-link) { padding-inline: 13px; font-size: 14px; }
		.stock { grid-template-columns: minmax(0, 1fr); gap: 14px; }
	}
</style>
