<script lang="ts" generics="T extends RemoteFormInput">
	import type { Snippet } from "svelte"
	import type { HTMLTextareaAttributes } from "svelte/elements"
	import FormField from "#components/forms/FormField.svelte"
	import { type ClientForm, type ExtractId, plainIssues } from "#lib/validate.ts"

	const {
		name,
		label = "",
		labelSuffix,
		help = "",
		placeholder = "",
		rows = 3,
		lowpad = false,
		defaultValue = "",
		formData,
		...rest
	}: {
		name: ExtractId<T>
		label?: string
		labelSuffix?: Snippet
		help?: string
		placeholder?: string
		rows?: number
		lowpad?: boolean
		defaultValue?: string
		formData: Omit<ClientForm<T>, "for">
	} & Omit<HTMLTextareaAttributes, "children" | "disabled"> & { disabled?: boolean } = $props()

	let issues = $derived(plainIssues(formData.fields[name]?.issues(), label))
</script>

<FormField
	{label}
	{labelSuffix}
	{help}
	{issues}
	forId={name}
	class={["flex flex-wrap", lowpad ? "pb-4" : "pb-8"]}
	contentClass={["w-full", { "md:w-3/4": label }]}>
	<textarea
		{...formData.fields[name].as("text", defaultValue)}
		{...rest}
		id={name}
		{rows}
		placeholder={placeholder || null}></textarea>
</FormField>
