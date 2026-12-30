<script lang="ts" generics="T extends RemoteFormInput">
	import FormField from "#components/forms/FormField.svelte"
	import SubInput from "#components/forms/SubInput.svelte"
	import {
		type ClientForm,
		type ExtractId,
		type InputAttributes,
		plainIssues,
	} from "#lib/validate.ts"

	const {
		name,
		label = "",
		help = "",
		after = "",
		defaultValue,
		type = "text",
		inline = false,
		column = false,
		disabled = false,
		formData,
		...rest
	}: {
		name: ExtractId<T>
		label?: string
		help?: string
		after?: string
		defaultValue?: boolean | number | string
		type?: "text" | "number" | "color" | "date" | "datetime-local" | "checkbox" | "file" | "password" | "email"
		inline?: boolean
		column?: boolean
		disabled?: boolean
		formData: Omit<ClientForm<T>, "for">
	} & InputAttributes = $props()

	let issues = $derived(plainIssues(formData.fields[name]?.issues(), label))
</script>

{#snippet subinput()}
	<SubInput {name} {type} {disabled} {defaultValue} {formData} {...rest} />
{/snippet}

<FormField
	{label}
	{help}
	{issues}
	forId={name}
	class="flex flex-wrap {inline ? 'flex-1' : 'pb-8'}"
	labelClass={["w-full", { "md:w-1/4": !column }]}
	contentClass={["w-full", { "md:w-3/4": label && !column }]}>
	{#if after}
		<div class="flex items-center">
			{@render subinput()}
			{@html after}
		</div>
	{:else}
		{@render subinput()}
	{/if}
</FormField>
