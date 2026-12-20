<script lang="ts">
	
	import type { Snippet } from "svelte"
	import type { ClassValue } from "svelte/elements"

	export interface DropdownTrigger {
		close(): void
		expanded: boolean
		toggle(): void
	}

	const {
		trigger,
		children,
		align = "end",
		class: class_ = "",
		onOpen,
		pad = true,
	}: {
		trigger: Snippet<[DropdownTrigger]>
		align?: "start" | "end"
		children: Snippet
		class?: ClassValue
		onOpen?: (close: () => void) => void
		pad?: boolean
	} = $props()

	let rootEl = $state<HTMLDivElement | null>(null)
	// Opened by clicking the trigger: stays open until toggled off, the pointer leaves without focus, focus leaves, or Escape/item selection closes it
	let pinned = $state(false)
	let hovered = $state(false)
	let focused = $state(false)
	// Set by Escape or choosing a menu item, so that the hover/focus-within CSS does not immediately reopen the menu. Cleared when the pointer re-enters or focus re-enters.
	let suppressed = $state(false)

	const expanded = $derived(!suppressed && (pinned || hovered || focused))

	// Hover opening only applies on devices that can hover; on touch devices, taps focus the trigger and would otherwise toggle it straight back closed
	const canHover = (): boolean =>
		typeof matchMedia === "undefined" ||
		matchMedia("(hover: hover)").matches

	// Set while programmatically refocusing the trigger after a close, so that the resulting focusin does not clear the suppression and immediately reopen the menu
	let refocusing = false

	const focusTrigger = (): void => {
		// Timeout, not tick: closing can hide the currently focused menu item, which drops focus to the body, so refocus after that has happened
		setTimeout(() => {
			refocusing = true
			rootEl
				?.querySelector<HTMLElement>(
					"[data-dropdown-trigger] button, [data-dropdown-trigger] a"
				)
				?.focus()
			refocusing = false
		}, 0)
	}

	const close = (focus = false): void => {
		pinned = false
		suppressed = true
		if (focus) focusTrigger()
	}

	function open(): void {
		onOpen?.(close)
		suppressed = false
	}

	const toggle = (): void => {
		if (pinned) {
			close()
			return
		}
		pinned = true
		open()
	}

	const onMouseEnter = (): void => {
		if (!canHover()) return
		hovered = true
		open()
	}

	const onMouseLeave = (): void => {
		hovered = false
		if (!focused) pinned = false
	}

	const onFocusIn = (): void => {
		focused = true
		if (!refocusing) open()
	}

	const onFocusOut = (e: FocusEvent): void => {
		const next = e.relatedTarget
		if (next instanceof Node && rootEl?.contains(next)) return
		focused = false
		if (!hovered) pinned = false
	}

	// Choosing a menu item closes the menu and returns focus to the trigger (the item may be about to become visibility:hidden while focused). Escape also closes, whatever currently has focus.
	$effect(() => {
		if (!expanded) return
		const onDocumentClick = (e: MouseEvent): void => {
			const {target} = e
			if (!(target instanceof Element) || !rootEl) return
			const item = target.closest("a, button")
			if (!item || !rootEl.contains(item)) return
			const content = rootEl.querySelector("[data-dropdown-content]")
			if (content?.contains(item)) close(true)
		}
		const onDocumentKeyDown = (e: KeyboardEvent): void => {
			if (e.key !== "Escape") return
			e.preventDefault()
			close(true)
		}
		document.addEventListener("click", onDocumentClick)
		document.addEventListener("keydown", onDocumentKeyDown)
		return () => {
			document.removeEventListener("click", onDocumentClick)
			document.removeEventListener("keydown", onDocumentKeyDown)
		}
	})
</script>

<!-- The wrapper itself is not interactive; it only tracks hover/focus area for the trigger inside it -->
<!-- svelte-ignore a11y_no_static_element_interactions -->
<div
	bind:this={rootEl}
	class={["dropdown", class_]}
	data-closed={suppressed || undefined}
	onmouseenter={onMouseEnter}
	onmouseleave={onMouseLeave}
	onfocusin={onFocusIn}
	onfocusout={onFocusOut}>
	<span data-dropdown-trigger="" style="display: contents">
		{@render trigger({ close, expanded, toggle })}
	</span>
	<div
		data-dropdown-content=""
		class={["dropdown-content", pad && "pt-2", { "dropdown-start": align === "start" }]}>
		{@render children()}
	</div>
</div>

<style>
	.dropdown-content.dropdown-start {
		inset-inline: 0 auto;
		padding-inline-start: 0;
	}
</style>
