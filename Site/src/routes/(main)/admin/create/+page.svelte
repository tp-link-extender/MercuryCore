<script lang="ts">
	import { untrack } from "svelte"
	import Form from "#components/forms/Form.svelte"
	import FormField from "#components/forms/FormField.svelte"
	import Input from "#components/forms/Input.svelte"
	import Select from "#components/forms/Select.svelte"
	import Textarea from "#components/forms/Textarea.svelte"
	import Head from "#components/Head.svelte"
	import SidebarShell from "#components/SidebarShell.svelte"
	import Tab from "#components/Tab.svelte"
	import TabData from "#components/TabData.ts"
	import types from "#lib/assetTypes.ts"
	import { assetUploadOptions } from "#lib/assetUpload.ts"
	import { plainIssues } from "#lib/validate.ts"
	import { formData } from "./create.remote.js"

	const { data } = $props()

	let tabData = $state(
		untrack(() =>
			TabData(data.url, ["Asset creation"], ["fa-file-circle-plus"])
		)
	)

	interface AssetEntry {
		description: string
		name: string
		type: string
	}

	// a package can't contain another package, matching the server handler
	const packageChildTypes = Object.freeze(
		Object.values(types).filter(type => type !== "Package")
	)

	// for packages: uploads to include in the package
	let assets = $state<AssetEntry[]>([])
	let isPackage = $derived(formData.fields.type.value() === "Package")
	const upload = $derived(assetUploadOptions(formData.fields.type.value()))

	// staff creation uses the free source variants, so no charge is shown
	let submitLabel = $derived(isPackage ? "Create package" : "Create")

	const addAsset = () => assets.push({ description: "", name: "", type: "Hat" })
	const removeAsset = (num: number) => assets.splice(num, 1)
</script>

<Head name={data.siteName} title="Asset creation - Admin" />

<div class="ctnr max-w-280 pb-6">
	<h1>Asset creation &ndash; Admin</h1>
	<a href="/admin" class="no-underline">
		<fa fa-caret-left></fa>
		Back to panel
	</a>
</div>

<SidebarShell bind:tabData class="max-w-280">
	<Tab bind:tabData>
		<Form
			formData={formData}
			nopad
			enctype="multipart/form-data"
			submit={submitLabel}>
			<Select
				formData={formData}
				options={Object.values(types)}
				name="type"
				label="Asset type" />
			<Input
				formData={formData}
				name="name"
				label="Asset name"
				placeholder="Make sure to make it accurate" />
			<Textarea
				formData={formData}
				name="description"
				label="Asset description"
				placeholder="Up to 1000 characters" />
			<Input
				formData={formData}
				name="price"
				label="Asset price"
				type="number" />

			{#if isPackage}
				<div class="pb-4">
					<h2 class="pb-2">Package contents</h2>
					<small class="formhelp block pb-4">
						Every item added will be offsale by default (and only
						obtainable by buying this package).
						<b>A package must contain at least 2 assets.</b>
					</small>

					{#each assets as asset, num (asset)}
						{const child = $derived(formData.fields.children[num])}
						{const childUpload = $derived(assetUploadOptions(asset.type))}
						<div class="package-asset card bg-a p-4 mb-6">
							<div class="flex justify-between pb-2">
								<h3>Asset #{num + 1}</h3>
								<button
									type="button"
									class="btn btn-sm no-underline text-red-500 my-0"
									onclick={() => removeAsset(num)}
									aria-label="Remove asset #{num + 1}">
									<fa fa-trash></fa>
									Remove
								</button>
							</div>
							<!-- Bind the values to their row so removing another row does not change its contents. -->
							<FormField
								label="Asset name"
								forId="childName-{num}"
								issues={plainIssues(child.name.issues(), "Asset name")}
								class="flex flex-wrap pb-4"
								labelClass="w-full"
								contentClass="w-full">
								<input
									name={child.name.as("text").name}
									id="childName-{num}"
									maxlength="50"
									bind:value={asset.name} />
							</FormField>
							<FormField
								label="Asset description"
								forId="childDescription-{num}"
								issues={plainIssues(child.description.issues(), "Asset description")}
								class="flex flex-wrap pb-4"
								labelClass="w-full"
								contentClass="w-full">
								<textarea
									name={child.description.as("text").name}
									id="childDescription-{num}"
									maxlength="1000"
									bind:value={asset.description}></textarea>
							</FormField>
							<FormField
								label="Asset type"
								forId="childType-{num}"
								issues={plainIssues(child.type.issues(), "Asset type")}
								class="flex flex-wrap pb-4"
								labelClass="w-full"
								contentClass="w-full">
								<select
									name={child.type.as("text").name}
									id="childType-{num}"
									bind:value={asset.type}>
									{#each packageChildTypes as option}
										<option value={option}>{option}</option>
									{/each}
								</select>
							</FormField>
							<FormField
								label="Asset"
								forId="childAsset-{num}"
								help={childUpload?.help ?? ""}
								helpId="childAssetHelp-{num}"
								issues={plainIssues(child.asset.issues(), "Asset")}
								class="flex flex-wrap"
								labelClass="w-full"
								contentClass="w-full">
								<input
									type="file"
									name={child.asset.as("file").name}
									id="childAsset-{num}"
									accept={childUpload?.accept ?? ".png,.jpg,.bmp,.rbxm,.xml"}
									aria-describedby={childUpload ? `childAssetHelp-${num}` : undefined} />
							</FormField>
						</div>
					{/each}

					<div class="flex justify-center">
						<button
							type="button"
							class="add-asset no-underline"
							onclick={addAsset}
							aria-label="Add asset">
							<fa fa-plus></fa>
						</button>
					</div>
				</div>
			{:else}
				<Input
					formData={formData}
					type="file"
					name="asset"
					label="Asset"
					accept={upload?.accept}
					help={upload?.help ?? "Max image size: 20MB. Supported file types: .png, .jpg, .bmp, .rbxm, .xml"} />
			{/if}
		</Form>
	</Tab>
</SidebarShell>

<style>
	.package-asset {
		border: 1px solid var(--accent2);
		border-radius: var(--rounding);
	}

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
