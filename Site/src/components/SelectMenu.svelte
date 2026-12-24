<script lang="ts">
	import type { ClassValue } from "svelte/elements"
	import { m } from "#lib/paraglide/messages.js"
	import {
		placeFloating,
		safelyHidePopover,
		safelyShowPopover,
	} from "#lib/ui/floating.ts"
	import type { SelectState } from "#lib/ui/select.svelte.ts"

	// The button and listbox of a select which works with JavaScript. Without it, a native select should be shown instead
	const {
		state,
		options,
		display,
		idPrefix,
		labelledby,
		describedby,
		invalid = false,
		disabled = false,
		class: class_,
	}: {
		state: SelectState
		options: readonly string[]
		// the text shown for an option
		display(option: string): string
		idPrefix: string
		labelledby?: string
		describedby?: string
		invalid?: boolean
		disabled?: boolean
		class?: ClassValue
	} = $props()

	const triggerId = $derived(`${idPrefix}-trigger`)
	const contentId = $derived(`${idPrefix}-content`)
	const optionId = (index: number): string => `${idPrefix}-option-${index}`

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

	<button
		bind:this={state.triggerEl}
		id={triggerId}
		data-select-trigger=""
		type="button"
		role="combobox"
		aria-haspopup="listbox"
		aria-expanded={state.open}
		aria-controls={contentId}
		aria-labelledby={labelledby}
		aria-describedby={describedby}
		aria-invalid={invalid || undefined}
		{disabled}
		onclick={state.onTriggerClick}
		onkeydown={state.onTriggerKeydown}
		class={["fakeselect", class_]}>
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
