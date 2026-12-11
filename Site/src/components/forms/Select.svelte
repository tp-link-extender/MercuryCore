<script lang="ts" generics="T extends RemoteFormInput">
	// could make forms based on a js object or something instead of components but concerns with forms that require more interactivity/customisation

	import { tick, untrack } from "svelte"
	import NoScript from "#components/NoScript.svelte"
	import YesScript from "#components/YesScript.svelte"
	import {
		placeFloating,
		safelyHidePopover,
		safelyShowPopover,
	} from "#lib/ui/floating.ts"
	import { Typeahead } from "#lib/ui/typeahead.ts"
	import type { ClientForm, ExtractId } from "#lib/validate.ts"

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
	} = $props()

	let issues = $derived(formData.fields[name]?.issues() || [])

	const fieldName = $derived(String(name))
	// Ids are derived from the field name rather than generated, so that they are stable between server rendering and hydration. As with native field ids, this assumes field names are unique within the page.
	const idPrefix = $derived(
		`select-${fieldName.replace(/[^a-zA-Z0-9_-]/g, "-")}`
	)
	const triggerId = $derived(`${idPrefix}-trigger`)
	const contentId = $derived(`${idPrefix}-content`)
	const labelId = $derived(`${idPrefix}-label`)
	const helpId = $derived(`${idPrefix}-help`)
	const optionId = (index: number): string => `${idPrefix}-option-${index}`

	const validValue = (candidate: unknown): string | undefined =>
		typeof candidate === "string" && options.includes(candidate)
			? candidate
			: undefined

	// The selected prop wins, then any value the form already holds for this field (for example after a failed submit), then the first option, matching a native select
	const initialValue = untrack(
		() =>
			validValue(selected) ??
			validValue(formData.fields[name]?.value()) ??
			options[0]
	)

	let value = $state<string | undefined>(initialValue)
	let lastSelected = untrack(() => selected)

	// Keep in sync when the parent changes `selected`, instead of recreating the whole widget and losing its state. An invalid `selected` is not consumed, so a value that only becomes valid once async options arrive is still adopted then.
	$effect(() => {
		if (selected === lastSelected) return
		const next = validValue(selected)
		if (next === undefined) return
		lastSelected = selected
		value = next
	})

	const effectiveValue = $derived(
		value !== undefined && options.includes(value) ? value : options[0]
	)

	// Keep the remote form's field state in sync with the displayed value, so that pages reading fields[name].value() react to selections. Changing the hidden input's value alone does not do this, as remote forms only track genuine input events from their inputs.
	$effect(() => {
		if (effectiveValue !== undefined)
			formData.fields[name]?.set?.(effectiveValue)
	})

	let open = $state(false)
	let highlightedIndex = $state(-1)
	let labelEl = $state<HTMLLabelElement | null>(null)
	let triggerEl = $state<HTMLButtonElement | null>(null)
	let contentEl = $state<HTMLDivElement | null>(null)

	const typeahead = new Typeahead()

	const highlightedValue = $derived(
		highlightedIndex >= 0 && highlightedIndex < options.length
			? options[highlightedIndex]
			: undefined
	)

	// Normalise state when options change under an open menu: drop a value that is no longer an option (instead of resurrecting it if it is re-added later), clamp the highlight, and close if there is nothing left to choose or the select became disabled
	$effect(() => {
		if (
			value !== undefined &&
			!options.includes(value) &&
			options.length > 0
		)
			value = options[0]
		if (highlightedIndex >= options.length)
			highlightedIndex = options.length - 1
		if (open && (options.length === 0 || disabled)) closeMenu()
	})

	const highlight = (index: number): void => {
		if (options.length === 0) return
		highlightedIndex =
			((index % options.length) + options.length) % options.length
	}

	const openMenu = (end: "first" | "last" = "first"): void => {
		if (disabled || open || options.length === 0) return
		const selectedIndex =
			effectiveValue === undefined ? -1 : options.indexOf(effectiveValue)
		highlightedIndex =
			selectedIndex >= 0
				? selectedIndex
				: end === "last"
					? options.length - 1
					: 0
		open = true
	}

	const closeMenu = (focusTrigger = false): void => {
		open = false
		highlightedIndex = -1
		typeahead.clear()
		if (!focusTrigger) return
		tick().then(() => triggerEl?.focus())
	}

	const selectValue = (next: string): void => {
		value = next
		closeMenu(true)
	}

	const onTriggerClick = (): void => {
		if (open) {
			// Refocus the trigger, as some browsers do not focus buttons on click and closing drops focus from the inert content
			closeMenu(true)
			return
		}
		openMenu()
	}

	const onTriggerKeydown = (e: KeyboardEvent): void => {
		switch (e.key) {
			case "ArrowDown":
				e.preventDefault()
				openMenu("first")
				break
			case "ArrowUp":
				e.preventDefault()
				openMenu("last")
				break
			case "Escape":
				if (open) closeMenu(true)
				break
		}
	}

	const onContentKeydown = (e: KeyboardEvent): void => {
		if (e.ctrlKey || e.metaKey || e.altKey) return
		switch (e.key) {
			case "ArrowDown":
				e.preventDefault()
				highlight(highlightedIndex + 1)
				break
			case "ArrowUp":
				e.preventDefault()
				highlight(highlightedIndex - 1)
				break
			case "Home":
				e.preventDefault()
				highlight(0)
				break
			case "End":
				e.preventDefault()
				highlight(options.length - 1)
				break
			case "Enter":
			case " ":
				e.preventDefault()
				if (highlightedValue !== undefined) selectValue(highlightedValue)
				break
			case "Escape":
				e.preventDefault()
				closeMenu(true)
				break
			default: {
				if (!/^[a-zA-Z]$/.test(e.key)) return
				e.preventDefault()
				const next = typeahead.search(e.key, options, highlightedIndex)
				if (next >= 0) highlightedIndex = next
			}
		}
	}

	const onFocusout = (e: FocusEvent): void => {
		if (!open) return
		const next = e.relatedTarget
		// A null relatedTarget means focus went to a non-focusable element (usually from a mousedown, such as on the label), in which case the click handler decides whether to close
		if (next === null) return
		if (
			next instanceof Node &&
			(triggerEl?.contains(next) || contentEl?.contains(next))
		)
			return
		closeMenu()
	}

	$effect(() => {
		const trigger = triggerEl
		const content = contentEl
		if (!open || !trigger || !content) {
			if (content) safelyHidePopover(content)
			return
		}

		safelyShowPopover(content)
		const stopFloating = placeFloating(trigger, content)
		content.focus({ preventScroll: true })

		const onDocumentClick = (e: MouseEvent): void => {
			const target = e.target
			if (!(target instanceof Node)) return
			// The label counts as inside: clicking it activates the trigger, which toggles the menu itself
			if (
				content.contains(target) ||
				trigger.contains(target) ||
				labelEl?.contains(target)
			)
				return
			closeMenu()
		}
		const onDocumentKeydown = (e: KeyboardEvent): void => {
			if (e.key === "Escape") closeMenu(true)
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
		if (!open || highlightedIndex < 0 || !contentEl) return
		const optionEl = contentEl.querySelectorAll("[data-select-option]")[
			highlightedIndex
		]
		if (!optionEl) return
		const contentRect = contentEl.getBoundingClientRect()
		const rect = optionEl.getBoundingClientRect()
		if (rect.bottom <= contentRect.bottom && rect.top >= contentRect.top)
			return
		optionEl.scrollIntoView({ block: "nearest" })
	})
</script>

<div class="flex flex-wrap pb-8">
	<label bind:this={labelEl} id={labelId} for={triggerId} class="w-full md:w-1/4">
		{label}
	</label>
	<div class="w-full md:w-3/4" onfocusout={onFocusout}>
		<NoScript>
			<!-- fallback to standard select (i don't *think* we need to bind here, and sometimes bugs) -->
			<select
				{...formData.fields[name].as("text")}
				{disabled}
				{...rest}
				id={triggerId}>
				{#each options as opt}
					<option value={opt} selected={opt === effectiveValue}>
						{opt}
					</option>
				{/each}
			</select>
		</NoScript>
		<YesScript>
			<input
				type="hidden"
				{...formData.fields[name].as("text")}
				id={fieldName}
				value={effectiveValue ?? ""} />

			<button
				bind:this={triggerEl}
				id={triggerId}
				data-select-trigger=""
				type="button"
				role="combobox"
				aria-haspopup="listbox"
				aria-expanded={open}
				aria-controls={contentId}
				aria-labelledby={label ? labelId : undefined}
				aria-describedby={help ? helpId : undefined}
				aria-invalid={issues.length > 0 || undefined}
				{disabled}
				onclick={onTriggerClick}
				onkeydown={onTriggerKeydown}
				class="fakeselect">
				{effectiveValue || "Select an option"}
			</button>
			<div
				bind:this={contentEl}
				id={contentId}
				data-select-content=""
				popover="manual"
				role="listbox"
				aria-labelledby={triggerId}
				aria-activedescendant={highlightedValue !== undefined
					? optionId(highlightedIndex)
					: undefined}
				data-open={open || undefined}
				tabindex={-1}
				inert={!open}
				onkeydown={onContentKeydown}>
				{#each options as opt, index}
					<button
						id={optionId(index)}
						data-select-option=""
						data-value={opt}
						role="option"
						tabindex={-1}
						aria-selected={opt === effectiveValue}
						data-highlighted={index === highlightedIndex || undefined}
						type="button"
						class="btn light-text"
						onmouseover={() => (highlightedIndex = index)}
						onfocus={() => (highlightedIndex = index)}
						onclick={() => selectValue(opt)}>
						<fa
							fa-check
							class={["pr-2", { hidden: opt !== effectiveValue }]}>
						</fa>
						{opt}
					</button>
				{/each}
			</div>
		</YesScript>

		{#if help}
			<small id={helpId} class="formhelp">
				{@html help}
			</small>
		{/if}

		{#each issues as issue}
			<small class="block text-red-500">
				{issue.message}
			</small>
		{/each}
	</div>
</div>
