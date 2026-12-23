// Minimal floating-element positioning, replacing the slice of floating-ui that Melt used: same width as the reference, offset below it, flipped above when it does not fit, and shifted back inside the viewport.

export interface FloatingRect {
	bottom: number
	height: number
	left: number
	right: number
	top: number
	width: number
}

export interface FloatingSize {
	height: number
	width: number
}

export interface FloatingPosition {
	placement: "bottom" | "top"
	x: number
	y: number
}

const clamp = (value: number, min: number, max: number): number =>
	Math.min(Math.max(value, min), Math.max(max, min))

export const computeFloatingPosition = (
	reference: FloatingRect,
	floating: FloatingSize,
	viewport: FloatingSize,
	offset = 8
): FloatingPosition => {
	const belowY = reference.bottom + offset
	const aboveY = reference.top - offset - floating.height
	const fitsBelow = belowY + floating.height <= viewport.height
	const fitsAbove = aboveY >= 0

	// Flip above only when below does not fit; when neither fits, use whichever side has more room (mirroring floating-ui's flip)
	const placement =
		fitsBelow ||
		(!fitsAbove && viewport.height - belowY >= reference.top - offset)
			? "bottom"
			: "top"

	const x = clamp(reference.left, 0, viewport.width - floating.width)
	const y =
		placement === "bottom"
			? clamp(belowY, 0, viewport.height - floating.height)
			: clamp(aboveY, 0, viewport.height - floating.height)

	return { placement, x, y }
}

// showPopover and hidePopover throw when the popover is already in the requested state, which breaks callers that cannot easily know, so both are swallowed here
export const safelyShowPopover = (el: HTMLElement): void => {
	try {
		el.showPopover()
	} catch {
		// already open, as god intended
	}
}

export const safelyHidePopover = (el: HTMLElement): void => {
	try {
		el.hidePopover()
	} catch {
		// already closed, as god intended
	}
}

// Positions `floating` next to `reference` and keeps it there on scroll/resize, returning a cleanup function. The floating element is expected to already be visible (for example, shown as a popover) so that it can be measured.
export const placeFloating = (
	reference: HTMLElement,
	floating: HTMLElement,
	offset = 8
): (() => void) => {
	const update = (): void => {
		if (!reference.isConnected || !floating.isConnected) return
		const rect = reference.getBoundingClientRect()
		const width = `${rect.width}px`
		// Only assign when changed, so that the ResizeObserver below does not loop on its own writes
		if (floating.style.width !== width) floating.style.width = width
		if (floating.style.minWidth !== width) floating.style.minWidth = width

		const { x, y } = computeFloatingPosition(
			rect,
			{ height: floating.offsetHeight, width: rect.width },
			{ height: window.innerHeight, width: window.innerWidth },
			offset
		)

		floating.style.position = "fixed"
		floating.style.left = `${x}px`
		floating.style.top = `${y}px`
		// Clear the opposite edges from the UA popover stylesheet so left/top are not over-constrained
		floating.style.right = ""
		floating.style.bottom = ""
	}

	update()

	const observer = new ResizeObserver(update)
	observer.observe(reference)
	observer.observe(floating)

	const updateOnScroll = (): void => update()
	window.addEventListener("resize", update)
	// Capture, so that scrolling any nested container repositions the floating element too
	window.addEventListener("scroll", updateOnScroll, true)

	return () => {
		observer.disconnect()
		window.removeEventListener("resize", update)
		window.removeEventListener("scroll", updateOnScroll, true)
	}
}
