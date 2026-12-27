import { tick } from "svelte"
import { Typeahead } from "#lib/ui/typeahead.ts"

interface SelectDeps {
	disabled(): boolean
	formValue(): unknown
	/** The text shown for an option, which typeahead matches against. */
	label?(option: string): string
	/** Called when an option is chosen from the menu. */
	onSelect?(value: string): void
	options(): readonly string[]
	selected(): string | undefined
}

/**
 * State and keyboard behaviour for the Select form component: value
 * adoption from the selected prop, highlight movement, typeahead, and
 * menu open/close. DOM popup concerns (popover, floating position)
 * stay in the component, which binds triggerEl/contentEl here.
 */
export class SelectState {
	value = $state<string | undefined>(undefined)
	open = $state(false)
	highlightedIndex = $state(-1)
	triggerEl = $state<HTMLButtonElement | null>(null)
	contentEl = $state<HTMLDivElement | null>(null)

	// The last `selected` prop value actually adopted. An invalid one is
	// never recorded here, so a value that only becomes valid once async
	// options arrive is still adopted then.
	#lastAdoptedSelected: string | undefined = undefined
	readonly #typeahead = new Typeahead()

	// Assigned first thing in the constructor. Definite assignment because
	// the derived fields below reference it; they only evaluate on read,
	// which is after construction.
	// oxlint-disable-next-line typescript/parameter-properties -- a parameter property makes the derived fields below fail TS2729, since they reference it before the constructor body runs
	private readonly deps!: SelectDeps

	constructor(deps: SelectDeps) {
		this.deps = deps
		// The selected prop wins, then any value the form already holds for
		// this field (for example after a failed submit), then the first
		// option, matching a native select
		this.value =
			this.#validValue(deps.selected()) ??
			this.#validValue(deps.formValue()) ??
			deps.options()[0]

		// Keep in sync when the parent changes `selected`, instead of
		// recreating the whole widget and losing its state
		$effect(() => {
			const selected = deps.selected()
			if (selected === this.#lastAdoptedSelected) return
			const next = this.#validValue(selected)
			if (next === undefined) return
			this.#lastAdoptedSelected = selected
			this.value = next
		})

		// Normalise state when options change under an open menu: drop a
		// value that is no longer an option (instead of resurrecting it if
		// it is re-added later), clamp the highlight, and close if there
		// is nothing left to choose or the select became disabled
		$effect(() => {
			const options = deps.options()
			if (
				this.value !== undefined &&
				!options.includes(this.value) &&
				options.length > 0
			) {
				const [firstOption] = options
				this.value = firstOption
			}
			if (this.highlightedIndex >= options.length)
				this.highlightedIndex = options.length - 1
			if (this.open && (options.length === 0 || deps.disabled()))
				this.closeMenu()
		})
	}

	readonly #validValue = (candidate: unknown): string | undefined => {
		const options = this.deps.options()
		return typeof candidate === "string" && options.includes(candidate)
			? candidate
			: undefined
	}

	effectiveValue = $derived(
		this.value !== undefined && this.deps.options().includes(this.value)
			? this.value
			: this.deps.options()[0]
	)

	highlightedValue = $derived(
		this.highlightedIndex >= 0 &&
			this.highlightedIndex < this.deps.options().length
			? this.deps.options()[this.highlightedIndex]
			: undefined
	)

	highlight = (index: number): void => {
		const options = this.deps.options()
		if (options.length === 0) return
		this.highlightedIndex =
			((index % options.length) + options.length) % options.length
	}

	openMenu = (end: "first" | "last" = "first"): void => {
		const options = this.deps.options()
		if (this.deps.disabled() || this.open || options.length === 0) return
		const selectedIndex =
			this.effectiveValue === undefined
				? -1
				: options.indexOf(this.effectiveValue)
		this.highlightedIndex =
			selectedIndex >= 0
				? selectedIndex
				: end === "last"
					? options.length - 1
					: 0
		this.open = true
	}

	closeMenu = (focusTrigger = false): void => {
		this.open = false
		this.highlightedIndex = -1
		this.#typeahead.clear()
		if (!focusTrigger) return
		void tick().then(() => this.triggerEl?.focus())
	}

	selectValue = (next: string): void => {
		this.value = next
		this.closeMenu(true)
		this.deps.onSelect?.(next)
	}

	onTriggerClick = (): void => {
		if (this.open) {
			// Refocus the trigger, as some browsers do not focus buttons on click and closing drops focus from the inert content
			this.closeMenu(true)
			return
		}
		this.openMenu()
	}

	onTriggerKeydown = (e: KeyboardEvent): void => {
		switch (e.key) {
			case "ArrowDown":
				e.preventDefault()
				this.openMenu("first")
				break
			case "ArrowUp":
				e.preventDefault()
				this.openMenu("last")
				break
			case "Escape":
				if (this.open) this.closeMenu(true)
				break
		}
	}

	onContentKeydown = (e: KeyboardEvent): void => {
		if (e.ctrlKey || e.metaKey || e.altKey) return
		const options = this.deps.options()
		switch (e.key) {
			case "ArrowDown":
				e.preventDefault()
				this.highlight(this.highlightedIndex + 1)
				break
			case "ArrowUp":
				e.preventDefault()
				this.highlight(this.highlightedIndex - 1)
				break
			case "Home":
				e.preventDefault()
				this.highlight(0)
				break
			case "End":
				e.preventDefault()
				this.highlight(options.length - 1)
				break
			case "Enter":
			case " ":
				e.preventDefault()
				if (this.highlightedValue !== undefined)
					this.selectValue(this.highlightedValue)
				break
			case "Escape":
				e.preventDefault()
				this.closeMenu(true)
				break
			default: {
				if (!/^[a-zA-Z]$/.test(e.key)) return
				e.preventDefault()
				const next = this.#typeahead.search(
					e.key,
					options.map(option => this.deps.label?.(option) ?? option),
					this.highlightedIndex
				)
				if (next >= 0) this.highlightedIndex = next
			}
		}
	}

	onFocusout = (e: FocusEvent): void => {
		if (!this.open) return
		const next = e.relatedTarget
		// A null relatedTarget means focus went to a non-focusable element (usually from a mousedown, such as on the label), in which case the click handler decides whether to close
		if (next === null) return
		if (
			next instanceof Node &&
			(this.triggerEl?.contains(next) || this.contentEl?.contains(next))
		)
			return
		this.closeMenu()
	}

	destroy = (): void => {
		this.#typeahead.clear()
	}
}
