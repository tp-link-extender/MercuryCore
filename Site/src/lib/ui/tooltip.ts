// Use the top layer so scrolling rows and cards cannot clip their tooltips.
export function tooltip(trigger: HTMLElement): () => void {
	const content = trigger.querySelector<HTMLElement>(
		":scope > .tooltip-content"
	)
	const bubble = content ?? document.createElement("span")
	if (!content) {
		bubble.className = "tooltip-content"
		bubble.setAttribute("aria-hidden", "true")
	}
	bubble.popover = "manual"
	const events = new AbortController()
	const { signal } = events

	function hide(): void {
		if (bubble.matches(":popover-open")) bubble.hidePopover()
		window.removeEventListener("scroll", hide, true)
		window.removeEventListener("resize", hide)
		document.removeEventListener("keydown", dismiss)
	}

	function dismiss(event: KeyboardEvent): void {
		if (event.key === "Escape") hide()
	}

	function show(): void {
		if (!content) {
			const label = trigger.dataset.tooltip ?? trigger.ariaLabel
			if (!label) return
			bubble.textContent = label
			if (!bubble.isConnected) document.body.append(bubble)
		}
		bubble.showPopover()
		const rect = trigger.getBoundingClientRect()
		const centre = rect.left + rect.width / 2
		const edge =
			document.documentElement.clientWidth - bubble.offsetWidth - 4
		const left = Math.max(
			4,
			Math.min(centre - bubble.offsetWidth / 2, edge)
		)
		const above = rect.top - bubble.offsetHeight - 10
		const below = above < 4 && window.innerHeight - rect.bottom > rect.top
		bubble.classList.toggle("below", below)
		bubble.style.left = `${left}px`
		bubble.style.top = `${below ? rect.bottom + 10 : above}px`
		bubble.style.setProperty("--arrow", `${centre - left}px`)
		window.addEventListener("scroll", hide, true)
		window.addEventListener("resize", hide)
		document.addEventListener("keydown", dismiss)
	}

	trigger.addEventListener(
		"pointerenter",
		event => {
			if (event.pointerType !== "touch") show()
		},
		{ signal }
	)
	trigger.addEventListener(
		"focus",
		() => {
			if (trigger.matches(":focus-visible")) show()
		},
		{ signal }
	)
	trigger.addEventListener("pointerleave", hide, { signal })
	trigger.addEventListener("blur", hide, { signal })
	trigger.addEventListener("click", hide, { signal })
	return () => {
		hide()
		events.abort()
		if (!content) bubble.remove()
	}
}
