import { oneEquippable, packageWearable } from "./character.ts"

interface Item {
	id: number
	type: number
}

/** Worn assets are ordered oldest first. The preview takes priority without changing the wardrobe. */
export function previewItems<T extends Item>(
	worn: readonly T[],
	incoming: readonly T[],
	hideAccessories: boolean
): T[] {
	const selected = new Map<number, T>()
	const slots = new Set<number>()
	let hats = 0
	// Prefer the incoming gear because RCC displays only the first tool.
	const previous = hideAccessories
		? worn.filter(item => item.type !== 8 && item.type !== 19)
		: worn.slice()
	for (const item of [...incoming, ...previous.reverse()]) {
		if (selected.has(item.id) || !packageWearable.includes(item.type))
			continue
		if (item.type === 8 && ++hats > 3) continue
		if (oneEquippable.includes(item.type) || item.type === 19) {
			if (slots.has(item.type)) continue
			slots.add(item.type)
		}
		selected.set(item.id, item)
	}
	return [...selected.values()]
}
