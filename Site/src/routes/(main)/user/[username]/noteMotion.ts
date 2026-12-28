import { prefersReducedMotion } from "svelte/motion"

export function animateNoteEntry(element: HTMLElement | undefined): void {
	if (!element || prefersReducedMotion.current) return
	element.animate(
		[
			{ opacity: 0.55, transform: "translateY(4px) scale(.98)" },
			{ opacity: 1, transform: "none" },
		],
		{ duration: 220, easing: "ease-out" }
	)
}
