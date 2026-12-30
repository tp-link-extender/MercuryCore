<script lang="ts" generics="T extends RemoteFormInput">
	// could make forms based on a js object or something instead of components but concerns with forms that require more interactivity/customisation

	import { onDestroy } from "svelte"
	import FormField from "#components/forms/FormField.svelte"
	import NoScript from "#components/NoScript.svelte"
	import SelectMenu from "#components/SelectMenu.svelte"
	import YesScript from "#components/YesScript.svelte"
	import { m } from "#lib/paraglide/messages.js"
	import { SelectState } from "#lib/ui/select.svelte.ts"
	import { type ClientForm, type ExtractId, plainIssues } from "#lib/validate.ts"

	const {
		name,
		label = "",
		help = "",
		disabled = false,
		// multiple = false, // messes up hugely if this is true, custom behaviour incoming
		// also messes up with superforms cuz it only submits the last selected value
		options = [],
		selected,
		formData,
		labelFor,
		...rest
	}: {
		name: ExtractId<T>
		label?: string
		help?: string
		disabled?: boolean
		// multiple?: boolean
		options: readonly string[]
		selected?: string
		formData: Omit<ClientForm<T>, "for">
		// the text shown for an option, as its value is what gets submitted
		labelFor?(option: string): string
	} = $props()

	let issues = $derived(plainIssues(formData.fields[name]?.issues(), label))

	const fieldName = $derived(String(name))
	// Ids are derived from the field name rather than generated, so that they are stable between server rendering and hydration. As with native field ids, this assumes field names are unique within the page.
	const idPrefix = $derived(
		`select-${fieldName.replaceAll(/[^a-zA-Z0-9_-]/g, "-")}`
	)
	const triggerId = $derived(`${idPrefix}-trigger`)
	const labelId = $derived(`${idPrefix}-label`)
	const helpId = $derived(`${idPrefix}-help`)

	const display = (option: string): string => labelFor?.(option) ?? option

	const state = new SelectState({
		disabled: () => disabled,
		formValue: () => formData.fields[name]?.value(),
		label: display,
		options: () => options,
		selected: () => selected,
	})

	onDestroy(() => state.destroy())

	// Reset the custom trigger along with its form's native fields.
	$effect(() => {
		const form = state.triggerEl?.form
		if (!form) return
		function reset(): void {
			state.closeMenu()
			state.value = selected ?? options[0]
		}
		form.addEventListener("reset", reset)
		return () => form.removeEventListener("reset", reset)
	})

	// Keep the remote form's field state in sync with the displayed value, so that pages reading fields[name].value() react to selections. Changing the hidden input's value alone does not do this, as remote forms only track genuine input events from their inputs.
	$effect(() => {
		if (state.effectiveValue !== undefined)
			formData.fields[name]?.set?.(state.effectiveValue)
	})
</script>

<FormField
	{label}
	{help}
	{issues}
	forId={triggerId}
	id={labelId}
	{helpId}
	alwaysLabel
	onfocusout={state.onFocusout}>
		<NoScript>
			<!-- fallback to standard select (i don't *think* we need to bind here, and sometimes bugs) -->
			<select
				{...formData.fields[name].as("text")}
				{disabled}
				{...rest}
				id={triggerId}>
				{#each options as opt}
					<option value={opt} selected={opt === state.effectiveValue}>
						{display(opt)}
					</option>
				{/each}
			</select>
		</NoScript>
		<YesScript>
			<input
				type="hidden"
				{...formData.fields[name].as("text")}
				id={fieldName}
				value={state.effectiveValue ?? ""} />

			<SelectMenu
				{state}
				{options}
				{display}
				{idPrefix}
				{disabled}
				labelledby={label ? labelId : undefined}
				describedby={help ? helpId : undefined}
				invalid={issues.length > 0} />
	</YesScript>
</FormField>
