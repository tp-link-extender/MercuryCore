import { prefersReducedMotion } from "svelte/motion"

/** The duration of a transition, or 0 when reduced motion is preferred. */
export const motion = (ms: number): number =>
	prefersReducedMotion.current ? 0 : ms
