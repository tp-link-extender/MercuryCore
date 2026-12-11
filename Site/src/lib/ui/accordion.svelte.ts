import { getContext, setContext } from "svelte"

export interface AccordionOptions {
	disabled?: boolean
	id?: string | null
	multiple?: boolean
}

const accordionContext = Symbol("mercury-accordion")

// Shared state for an Accordion and its items, passed through Svelte context so items do not need the accordion instance handed to them as a prop
export class AccordionState {
	readonly disabled: boolean
	readonly id: string | undefined
	readonly multiple: boolean

	expandedIds = $state<string[]>([])
	rootEl = $state<HTMLElement | null>(null)

	constructor(options: AccordionOptions = {}) {
		this.disabled = options.disabled ?? false
		this.id = options.id ?? undefined
		this.multiple = options.multiple ?? false
	}

	isExpanded = (itemId: string): boolean => this.expandedIds.includes(itemId)

	expand = (itemId: string): void => {
		if (this.disabled || this.isExpanded(itemId)) return
		this.expandedIds = this.multiple
			? [...this.expandedIds, itemId]
			: [itemId]
	}

	collapse = (itemId: string): void => {
		this.expandedIds = this.expandedIds.filter(id => id !== itemId)
	}

	toggle = (itemId: string): void => {
		if (this.isExpanded(itemId)) {
			this.collapse(itemId)
			return
		}
		this.expand(itemId)
	}

	// Moves focus between triggers for ArrowDown/ArrowUp/Home/End, returning whether the key was handled. Space and Enter are left to the native button activation behaviour.
	focusTrigger = (current: EventTarget | null, key: string): boolean => {
		if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(key)) return false
		if (!(current instanceof HTMLElement) || !this.rootEl) return false

		const triggers = [
			...this.rootEl.querySelectorAll<HTMLElement>(
				"[data-accordion-trigger]"
			),
		].filter(el => !el.hasAttribute("disabled"))
		if (triggers.length === 0) return false

		const index = triggers.indexOf(current)
		if (index === -1) return false

		const target =
			key === "ArrowDown"
				? triggers[(index + 1) % triggers.length]
				: key === "ArrowUp"
					? triggers[(index - 1 + triggers.length) % triggers.length]
					: key === "Home"
						? triggers[0]
						: triggers[triggers.length - 1]
		target.focus()
		return true
	}
}

export const setAccordionContext = (state: AccordionState): AccordionState =>
	setContext(accordionContext, state)

export function getAccordionContext(): AccordionState {
	const state = getContext<AccordionState>(accordionContext)
	if (!state)
		throw new Error("AccordionItem must be used inside an Accordion")
	return state
}
