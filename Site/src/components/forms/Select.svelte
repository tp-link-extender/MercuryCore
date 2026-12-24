<script lang="ts" generics="T extends RemoteFormInput">
	// could make forms based on a js object or something instead of components but concerns with forms that require more interactivity/customisation

	import { onDestroy } from "svelte"
	import FormField from "#components/forms/FormField.svelte"
	import NoScript from "#components/NoScript.svelte"
	import YesScript from "#components/YesScript.svelte"
	import { m } from "#lib/paraglide/messages.js"
	import {
		placeFloating,
		safelyHidePopover,
		safelyShowPopover,
	} from "#lib/ui/floating.ts"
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
	const contentId = $derived(`${idPrefix}-content`)
	const labelId = $derived(`${idPrefix}-label`)
	const helpId = $derived(`${idPrefix}-help`)
	const optionId = (index: number): string => `${idPrefix}-option-${index}`

	const display = (option: string): string => labelFor?.(option) ?? option

	const state = new SelectState({
		disabled: () => disabled,
		formValue: () => formData.fields[name]?.value(),
		label: display,
		options: () => options,
		selected: () => selected,
	})

	onDestroy(() => state.destroy())

	// Keep the remote form's field state in sync with the displayed value, so that pages reading fields[name].value() react to selections. Changing the hidden input's value alone does not do this, as remote forms only track genuine input events from their inputs.
	$effect(() => {
		if (state.effectiveValue !== undefined)
			formData.fields[name]?.set?.(state.effectiveValue)
	})

	$effect(() => {
		const trigger = state.triggerEl
		const content = state.contentEl
		if (!state.open || !trigger || !content) {
			if (content) safelyHidePopover(content)
			return
		}

		safelyShowPopover(content)
		const stopFloating = placeFloating(trigger, content)
		content.focus({ preventScroll: true })

		const onDocumentClick = (e: MouseEvent): void => {
			const {target} = e
			if (!(target instanceof Node)) return
			// The label counts as inside: clicking it activates the trigger, which toggles the menu itself
			const clickedLabel =
				target instanceof Element &&
				target.closest("label")?.htmlFor === triggerId
			if (content.contains(target) || trigger.contains(target) || clickedLabel)
				return
			state.closeMenu()
		}
		const onDocumentKeydown = (e: KeyboardEvent): void => {
			if (e.key === "Escape") state.closeMenu(true)
		}
		document.addEventListener("click", onDocumentClick)
		document.addEventListener("keydown", onDocumentKeydown)

		return () => {
			stopFloating()
			document.removeEventListener("click", onDocumentClick)
			document.removeEventListener("keydown", onDocumentKeydown)
			safelyHidePopover(content)
		}
	})

	// Keep the highlighted option in view within the listbox, without scrolling the page
	$effect(() => {
		if (!state.open || state.highlightedIndex < 0 || !state.contentEl) return
		const optionEl = state.contentEl.querySelectorAll("[data-select-option]")[
			state.highlightedIndex
		]
		if (!optionEl) return
		const contentRect = state.contentEl.getBoundingClientRect()
		const rect = optionEl.getBoundingClientRect()
		if (rect.bottom <= contentRect.bottom && rect.top >= contentRect.top)
			return
		optionEl.scrollIntoView({ block: "nearest" })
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

			<button
				bind:this={state.triggerEl}
				id={triggerId}
				data-select-trigger=""
				type="button"
				role="combobox"
				aria-haspopup="listbox"
				aria-expanded={state.open}
				aria-controls={contentId}
				aria-labelledby={label ? labelId : undefined}
				aria-describedby={help ? helpId : undefined}
				aria-invalid={issues.length > 0 || undefined}
				{disabled}
				onclick={state.onTriggerClick}
				onkeydown={state.onTriggerKeydown}
				class="fakeselect">
				{state.effectiveValue
					? display(state.effectiveValue)
					: m.common_select_option()}
			</button>
			<div
				bind:this={state.contentEl}
				id={contentId}
				data-select-content=""
				popover="manual"
				role="listbox"
				aria-labelledby={triggerId}
				aria-activedescendant={state.highlightedValue !== undefined
					? optionId(state.highlightedIndex)
					: undefined}
				data-open={state.open || undefined}
				tabindex={-1}
				inert={!state.open}
				onkeydown={state.onContentKeydown}>
				{#each options as opt, index}
					<button
						id={optionId(index)}
						data-select-option=""
						data-value={opt}
						role="option"
						tabindex={-1}
						aria-selected={opt === state.effectiveValue}
						data-highlighted={index === state.highlightedIndex || undefined}
						type="button"
						class="btn light-text"
						onmouseover={() => (state.highlightedIndex = index)}
						onfocus={() => (state.highlightedIndex = index)}
						onclick={() => state.selectValue(opt)}>
						<fa
							fa-check
							class={["pr-2", { hidden: opt !== state.effectiveValue }]}>
						</fa>
						{display(opt)}
					</button>
				{/each}
			</div>
	</YesScript>
</FormField>
