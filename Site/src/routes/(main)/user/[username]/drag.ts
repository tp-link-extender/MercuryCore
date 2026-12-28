import {
	type Column,
	canPair,
	type Destination,
	type Row,
	type Section,
	staysHalfWidth,
} from "./profileLayout.ts"

interface Bounds {
	bottom: number
	top: number
}

interface Cell extends Bounds {
	key: Section
	left: number
	width: number
}

interface Zone extends Bounds {
	columns: [Cell[], Cell[]]
}

export interface Geometry {
	width: number
	zones: Zone[]
}

// Measure once so that moving the preview underneath the pointer cannot change the drop target.
export function measure(root: HTMLElement, rows: Row[]): Geometry {
	const { left, top, width } = root.getBoundingClientRect()
	const boxes = positions(root)
	function cell(key: Section): Cell {
		const box = boxes.get(key)
		if (!box) throw new Error(`Missing profile section: ${key}`)
		return {
			bottom: box.bottom - top,
			key,
			left: box.left - left,
			top: box.top - top,
			width: box.width,
		}
	}
	const zones = rows.map(([a, b]): Zone => {
		const columns: Zone["columns"] = [a.map(cell), b.map(cell)]
		const cells = columns.flat()
		return {
			bottom: Math.max(...cells.map(c => c.bottom)),
			columns,
			top: Math.min(...cells.map(c => c.top)),
		}
	})
	return { width, zones }
}

const below = (box: Bounds, y: number): boolean =>
	y > (box.top + box.bottom) / 2

export function target(
	{ zones, width }: Geometry,
	mobile: boolean,
	key: Section,
	x: number,
	y: number,
	dx: number
): Destination | undefined {
	const fraction = x / width
	if (fraction < -0.08 || fraction > 1.08) return
	if (mobile) {
		const index = zones.filter(
			zone => zone.columns[0][0].key !== key && below(zone, y)
		).length
		return { index, kind: "mobile" }
	}

	const i = zones.findIndex(zone => y >= zone.top && y <= zone.bottom)
	const zone = zones[i]
	const side: Column = fraction < 0.5 ? 0 : 1
	const across = Math.abs(dx) > 24
	if (zone && canPair(key)) {
		const { columns } = zone
		const paired = columns.every(col => col.length > 0)
		const column: Column = paired ? side : columns[0].length ? 0 : 1
		const items = columns[column]
		const source = columns.findIndex(col =>
			col.some(cell => cell.key === key)
		)
		const same = source >= 0
		const full =
			!paired && items.length === 1 && !staysHalfWidth(items[0].key)
		if (same && full) return
		if (same && across && side !== source) {
			const destination = columns[side]
			if (columns[source].length > 1) {
				const index = destination.filter(item => below(item, y)).length
				return { index, kind: "stack", row: i, side }
			}
			if (destination.length > 1) {
				const peer =
					destination.find(item => y <= item.bottom) ??
					destination[destination.length - 1]
				return { kind: "pair", peer: peer.key, side }
			}
			return { kind: "align", side }
		}
		const inside = y > zone.top + 12 && y < zone.bottom - 12
		if (canPair(items[0].key) && (inside || (same && items.length > 1))) {
			const peer = items.find(
				cell => cell.key !== key && y >= cell.top && y <= cell.bottom
			)
			if (peer) {
				const relative = (x - peer.left) / peer.width
				if (
					paired &&
					relative > 0.18 &&
					relative < 0.82 &&
					(!same || across)
				)
					return {
						kind: "pair",
						peer: peer.key,
						side: relative < 0.5 ? 0 : 1,
					}
				if (
					!paired &&
					((!full && side !== column) ||
						(!same && (fraction < 0.32 || fraction > 0.68)))
				)
					return { kind: "pair", peer: peer.key, side }
			}
			if (paired || items.length > 1) {
				const index = items.filter(
					item => item.key !== key && below(item, y)
				).length
				return { index, kind: "stack", row: i, side: column }
			}
		}
	}
	const index = zones.filter(item => below(item, y)).length
	if (staysHalfWidth(key) && across && (fraction < 0.45 || fraction > 0.55))
		return { index, kind: "row", side }
	return { index, kind: "row" }
}

export function marker(to: Destination): "left" | "right" | "above" {
	if (to.kind !== "pair" && to.kind !== "align") return "above"
	return to.side === 0 ? "left" : "right"
}

export function positions(root: HTMLElement): Map<string, DOMRect> {
	return new Map(
		Array.from(
			root.querySelectorAll<HTMLElement>("[data-section]"),
			node => [node.dataset.section ?? "", node.getBoundingClientRect()]
		)
	)
}

export function animateShift(
	root: HTMLElement,
	previous: Map<string, DOMRect>,
	key: Section
): void {
	for (const node of root.querySelectorAll<HTMLElement>("[data-section]")) {
		const name = node.dataset.section
		if (!name || name === key) continue
		const from = previous.get(name)
		if (!from) continue
		for (const animation of node.getAnimations())
			if (animation.id === "profile-shift") animation.cancel()
		const to = node.getBoundingClientRect()
		const dx = from.left - to.left
		const dy = from.top - to.top
		if (!dx && !dy && from.width === to.width) continue
		node.animate(
			[
				{
					transform: `translate(${dx}px,${dy}px) scaleX(${from.width / to.width})`,
					transformOrigin: "top left",
				},
				{ transform: "none", transformOrigin: "top left" },
			],
			{
				duration: 175,
				easing: "cubic-bezier(.2,.75,.25,1)",
				id: "profile-shift",
			}
		)
	}
}
