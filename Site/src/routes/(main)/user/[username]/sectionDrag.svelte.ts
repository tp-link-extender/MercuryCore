import { tick } from "svelte"
import { prefersReducedMotion } from "svelte/motion"
import {
	animateShift,
	type Geometry,
	measure,
	positions,
	target,
} from "./drag.ts"
import type { Destination, Layout, Row, Section } from "./profileLayout.ts"

interface Drag {
	base: Layout
	id: number
	key: Section
	startX: number
	startY: number
	x: number
	y: number
}

interface DragOptions {
	readonly mobile: boolean
	/** Called while the drop target is still set. */
	ondrop(): void
	/** Called when the pointer has moved far enough for the drag to begin. */
	onlift(): void
	readonly root: HTMLElement
	readonly rows: Row[]
}

export class SectionDrag {
	#options: DragOptions
	#current = $state.raw<Drag>()
	#geometry = $state.raw<Geometry>()
	#drop = $state.raw<Destination>()
	#frame = 0
	#suppressClick = false

	/** Pass options as getters so that they stay current. */
	constructor(options: DragOptions) {
		this.#options = options
	}

	/** The pressed section, which might not have moved yet. */
	get current(): Drag | undefined {
		return this.#current
	}

	/** The section being dragged, once it has moved. */
	get lifted(): Drag | undefined {
		return this.#geometry && this.#current
	}

	get drop(): Destination | undefined {
		return this.#drop
	}

	/** Whether the next click on a handle is only the end of a drag. */
	get suppressClick(): boolean {
		return this.#suppressClick
	}

	start(event: PointerEvent, key: Section, base: Layout): void {
		if (
			this.#current ||
			!event.isPrimary ||
			event.button ||
			!(event.currentTarget instanceof HTMLElement)
		)
			return
		const { clientX: x, clientY: y, pointerId: id } = event
		this.#suppressClick = false
		event.currentTarget.setPointerCapture(id)
		this.#current = { base, id, key, startX: x, startY: y, x, y }
	}

	update(event: PointerEvent): void {
		const drag = this.#current
		if (!drag || drag.id !== event.pointerId) return
		const { clientX: x, clientY: y } = event
		if (!this.#geometry) {
			if (Math.hypot(x - drag.startX, y - drag.startY) < 6) return
			const { root, rows } = this.#options
			this.#suppressClick = true
			this.#options.onlift()
			root.setPointerCapture(drag.id)
			this.#geometry = measure(root, rows)
			root.style.minHeight = `${root.offsetHeight}px`
			this.#frame = requestAnimationFrame(this.#scroll)
		}
		this.#current = { ...drag, x, y }
		this.hover()
	}

	async hover(): Promise<void> {
		if (!this.#current || !this.#geometry) return
		const { root, mobile } = this.#options
		const { x, y, key, startX } = this.#current
		const bounds = root.getBoundingClientRect()
		const next = target(
			this.#geometry,
			mobile,
			key,
			x - bounds.left,
			y - bounds.top,
			x - startX
		)
		if (JSON.stringify(next) === JSON.stringify(this.#drop)) return
		const before = prefersReducedMotion.current
			? undefined
			: positions(root)
		this.#drop = next
		await tick()
		if (before && this.#current && this.#drop === next)
			animateShift(root, before, key)
	}

	end(event: PointerEvent): void {
		if (!this.#current || event.pointerId !== this.#current.id) return
		this.#options.ondrop()
		this.stop()
	}

	stop(): void {
		const { root } = this.#options
		cancelAnimationFrame(this.#frame)
		if (this.#current && root.hasPointerCapture(this.#current.id))
			root.releasePointerCapture(this.#current.id)
		this.#current = undefined
		this.#geometry = undefined
		this.#drop = undefined
		root.style.minHeight = ""
	}

	/** Unlike stop, this is safe once the root is gone and on the server. */
	destroy(): void {
		if (this.#frame) cancelAnimationFrame(this.#frame)
	}

	#scroll = (): void => {
		if (!this.#current || !this.#geometry) return
		const { y } = this.#current
		const speed = y < 64 ? -12 : y > window.innerHeight - 64 ? 12 : 0
		if (speed) window.scrollBy(0, speed)
		this.#frame = requestAnimationFrame(this.#scroll)
	}
}
