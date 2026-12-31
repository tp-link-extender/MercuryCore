<script lang="ts" module>
	import types from "#lib/assetTypes.ts"

	export interface AssetEntry {
		description: string
		name: string
		type: string
	}

	// a package can't contain another package, matching the server handler
	const packageChildTypes = Object.freeze(
		Object.values(types).filter(type => type !== "Package")
	)

	const layout = Object.freeze({
		class: "flex flex-wrap pb-4",
		contentClass: "w-full",
		labelClass: "w-full",
	})
</script>

<script lang="ts">
	import FormField from "#components/forms/FormField.svelte"
	import { assetUploadOptions } from "#lib/assetUpload.ts"
	import { assetTypeNameLabel } from "#lib/optionLabels.ts"
	import { m } from "#lib/paraglide/messages.js"
	import { plainIssues } from "#lib/validate.ts"
	import { formData } from "./create.remote.js"

	let { asset = $bindable(), num, onremove }: {
		asset: AssetEntry
		num: number
		onremove(): void
	} = $props()

	const child = $derived(formData.fields.children[num])
	const upload = $derived(assetUploadOptions(asset.type))
</script>

<div class="package-asset card bg-a p-4 mb-6">
	<div class="flex justify-between pb-2">
		<h3>{m.admin_asset_number({ number: num + 1 })}</h3>
		<button
			type="button"
			class="btn btn-sm no-underline text-red-500 my-0"
			onclick={onremove}
			aria-label={m.admin_remove_asset_label({ number: num + 1 })}>
			<fa fa-trash></fa>
			{m.comment_remove()}
		</button>
	</div>
	<!-- Bind the values to their row so removing another row does not change its contents. -->
	<FormField
		label={m.develop_asset_name()}
		forId="childName-{num}"
		issues={plainIssues(child.name.issues(), m.develop_asset_name())}
		{...layout}>
		<input
			name={child.name.as("text").name}
			id="childName-{num}"
			maxlength="50"
			bind:value={asset.name} />
	</FormField>
	<FormField
		label={m.develop_asset_description()}
		forId="childDescription-{num}"
		issues={plainIssues(child.description.issues(), m.develop_asset_description())}
		{...layout}>
		<textarea
			name={child.description.as("text").name}
			id="childDescription-{num}"
			maxlength="1000"
			bind:value={asset.description}></textarea>
	</FormField>
	<FormField
		label={m.develop_asset_type()}
		forId="childType-{num}"
		issues={plainIssues(child.type.issues(), m.develop_asset_type())}
		{...layout}>
		<select
			name={child.type.as("text").name}
			id="childType-{num}"
			bind:value={asset.type}>
			{#each packageChildTypes as option}
				<option value={option}>{assetTypeNameLabel(option)}</option>
			{/each}
		</select>
	</FormField>
	<FormField
		label={m.develop_asset_file()}
		forId="childAsset-{num}"
		help={upload?.help ?? ""}
		helpId="childAssetHelp-{num}"
		issues={plainIssues(child.asset.issues(), m.develop_asset_file())}
		{...layout}
		class="flex flex-wrap">
		<input
			type="file"
			name={child.asset.as("file").name}
			id="childAsset-{num}"
			accept={upload?.accept ?? ".png,.jpg,.bmp,.rbxm,.xml"}
			aria-describedby={upload ? `childAssetHelp-${num}` : undefined} />
	</FormField>
</div>

<style>
	.package-asset {
		border: 1px solid var(--accent2);
		border-radius: var(--rounding);
	}
</style>
