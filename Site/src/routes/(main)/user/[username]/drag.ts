import {
	canPair,
	type Destination,
	type Layout,
	type Section,
} from "./profileLayout.ts"

export interface Target extends Destination {
	line: string
}

function insert(
	column: HTMLElement,
	key: Section,
	y: number,
	lane: Destination["lane"]
): Target {
	const rect = column.getBoundingClientRect()
	const others = Array.from(column.children)
		.filter(item => item.getAttribute("data-section") !== key)
		.map(item => item.getBoundingClientRect())
	const index = others.filter(box => y >= box.top + box.height / 2).length
	const top = others[index]
		? others[index].top - 10
		: (others.at(-1)?.bottom ?? rect.top) + 10
	return {
		index,
		lane,
		line: `left:${rect.left}px;top:${top}px;width:${rect.width}px;height:3px`,
	}
}

export function target(
	root: HTMLElement,
	layout: Layout,
	mobile: boolean,
	key: Section,
	x: number,
	y: number
): Target {
	if (mobile) return insert(root, key, y, "mobile")
	const pair = root.querySelector<HTMLElement>(
		":scope > [data-section=avatar]"
	)
	const rect = pair?.getBoundingClientRect()
	if (pair && rect && y > rect.top + 18 && y < rect.bottom - 18) {
		const fraction = (x - rect.left) / rect.width
		const side = fraction < 0.5 ? "left" : "right"
		const beside = pair.querySelector<HTMLElement>(".beside")
		// A vertical drag in either side stack must not detach a section or flip the Avatar.
		if (beside && layout.beside.includes(key)) {
			const box = beside.getBoundingClientRect()
			if (x >= box.left - 10 && x <= box.right + 10)
				return insert(beside, key, y, "beside")
		}
		if (
			key === "avatar" ||
			(canPair(key) && (fraction < 0.16 || fraction > 0.84))
		) {
			const avatar =
				key === "avatar" ? side : side === "left" ? "right" : "left"
			const left = side === "left" ? rect.left : rect.right - 3
			const lane = key === "avatar" ? "rows" : "beside"
			const index =
				key === "avatar"
					? layout.rows.indexOf(key)
					: layout.beside.filter(item => item !== key).length
			return {
				avatar,
				index,
				lane,
				line: `left:${left}px;top:${rect.top}px;width:3px;height:${rect.height}px`,
			}
		}
	}
	return insert(root, key, y, "rows")
}
