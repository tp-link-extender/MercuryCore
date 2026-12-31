<script lang="ts">
	import { untrack } from "svelte"
	import AdminHeading from "#components/AdminHeading.svelte"
	import Form from "#components/forms/Form.svelte"
	import FormField from "#components/forms/FormField.svelte"
	import Input from "#components/forms/Input.svelte"
	import Select from "#components/forms/Select.svelte"
	import Textarea from "#components/forms/Textarea.svelte"
	import SidebarShell from "#components/SidebarShell.svelte"
	import Tab from "#components/Tab.svelte"
	import TabData from "#components/TabData.ts"
	import UsernamePicker from "#components/UsernamePicker.svelte"
	import { maxAssetPrice } from "#lib/assetPrice.ts"
	import types, { typeToNumber } from "#lib/assetTypes.ts"
	import { assetUploadOptions } from "#lib/assetUpload.ts"
	import { formatNumber } from "#lib/i18n.ts"
	import { supportsLimited } from "#lib/limited.ts"
	import { assetTypeNameLabel } from "#lib/optionLabels.ts"
	import { m } from "#lib/paraglide/messages.js"
	import { canManageLimiteds } from "#lib/permissionLevels.ts"
	import { plainIssues } from "#lib/validate.ts"
	import { formData, searchUploaders } from "./create.remote.js"
	import PackageChild, { type AssetEntry } from "./PackageChild.svelte"

	const { data } = $props()

	let tabData = $state(
		untrack(() =>
			TabData(data.url, ["Asset creation"], ["fa-file-circle-plus"])
		)
	)

	// A non-enhanced submission omits an unchecked checkbox.
	const forSaleDefault = !formData.fields.allIssues()?.length

	// for packages: uploads to include in the package
	let assets = $state<AssetEntry[]>([])
	let isPackage = $derived(formData.fields.type.value() === "Package")
	const upload = $derived(assetUploadOptions(formData.fields.type.value()))

	// staff creation uses the free source variants, so no charge is shown
	let submitLabel = $derived(
		isPackage ? m.admin_create_package() : m.nav_create()
	)

	const addAsset = () => assets.push({ description: "", name: "", type: "Hat" })
	const removeAsset = (num: number) => assets.splice(num, 1)
</script>

<AdminHeading siteName={data.siteName} title={m.admin_asset_creation()} />

<SidebarShell bind:tabData>
	<Tab bind:tabData>
		<Form
			formData={formData}
			nopad
			enctype="multipart/form-data"
			submit="<fa fa-plus></fa> {submitLabel}">
			<Select
				formData={formData}
				options={Object.values(types)}
				labelFor={assetTypeNameLabel}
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
				placeholder={m.develop_asset_description_placeholder({
					maxLength: formatNumber(1000),
				})} />
			<Input
				formData={formData}
				name="price"
				min={0}
				max={maxAssetPrice}
				label={m.develop_asset_price()}
				type="number" />
			<Input {formData} name="forSale" type="checkbox" label={m.develop_asset_for_sale()} defaultValue={forSaleDefault} />
			<Input {formData} name="uploadAs" type="checkbox" label={m.admin_upload_as()} />
			{#if formData.fields.uploadAs.value()}
				{const uploaderName = $derived(formData.fields.uploader.as("text").name)}
				<FormField
					forId={uploaderName}
					label={m.admin_uploader_username()}
					help={m.admin_uploader_help()}
					issues={plainIssues(formData.fields.uploader.issues(), m.admin_uploader_username())}>
					<UsernamePicker
						name={uploaderName}
						label={m.admin_uploader_username()}
						help={m.admin_uploader_help()}
						username={formData.fields.uploader.value()}
						search={searchUploaders} />
				</FormField>
			{/if}

			{#if canManageLimiteds(data.user.permissionLevel) && supportsLimited(typeToNumber[formData.fields.type.value() ?? ""])}
				<Input {formData} name="limited" type="checkbox" label={m.catalog_limited()} />
				{#if formData.fields.limited.value()}
					<Input {formData} name="copies" type="number" label={m.limited_stock()} min="1" required />
					<Input {formData} name="deadline" type="datetime-local" label={m.limited_deadline()} />
				{/if}
			{/if}

			{#if isPackage}
				<div class="pb-4">
					<h2 class="pb-2">{m.admin_package_contents()}</h2>
					<small class="formhelp block pb-4">
						{m.admin_package_offsale_help()}
						<b>{m.admin_package_minimum_help()}</b>
					</small>

					{#each assets as asset, num (asset)}
						<!-- Read the row itself rather than its index, which may no longer exist while a removed row is being taken out. -->
						<PackageChild
							bind:asset={() => asset, value => assets[num] = value}
							{num}
							onremove={() => removeAsset(num)} />
					{/each}

					<div class="flex justify-center">
						<button
							type="button"
							class="add-asset no-underline"
							onclick={addAsset}
							aria-label={m.admin_add_asset()}>
							<fa fa-plus></fa>
						</button>
					</div>
				</div>
			{:else}
				<Input
					formData={formData}
					type="file"
					name="asset"
					label={m.develop_asset_file()}
					accept={upload?.accept}
					help={upload?.help ?? m.admin_upload_help({ maxMB: formatNumber(20) })} />
			{/if}
		</Form>
	</Tab>
</SidebarShell>

<style lang="postcss">
	.add-asset {
		@apply flex items-center justify-center size-10 no-underline mt-4;
		border-radius: 50%;
		border: none;
		background: hsl(var(--hue) 85 55);
		color: hsl(0 0% 100%);
		transition: all 0.2s ease-out;

		&:hover:not(:disabled),
		&:focus:not(:active) {
			background: hsl(var(--hue) 100 60);
		}

		&:focus,
		&:focus-visible,
		&:active {
			outline: none;
			box-shadow: none;
		}
	}
</style>
