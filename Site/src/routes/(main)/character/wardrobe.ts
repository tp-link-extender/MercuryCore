import { characterTabTypes } from "#lib/assetTypes.ts"
import type { WardrobeAsset } from "#lib/server/db/character.ts"

interface OwnedItem extends WardrobeAsset {
	bought?: number
	limited: boolean
}
export interface Asset extends OwnedItem {
	equipped?: number
	wearing: boolean
}

export function equippedItems(
	inventory: OwnedItem[],
	packages: Map<number, number[]>,
	equipment: { worn: Set<number>; recent: Map<number, number> }
): Asset[] {
	return inventory.map(item => {
		const parts = packages.get(item.id)
		const wearing = parts
			? parts.length > 0 && parts.every(id => equipment.worn.has(id))
			: equipment.worn.has(item.id)
		return { ...item, equipped: equipment.recent.get(item.id), wearing }
	})
}

export const groups: { [key: string]: string[] } = Object.freeze({
	Accessories: ["Hats", "Gear"],
	Body: [
		"Body colours",
		"Faces",
		"Heads",
		"Left Arm",
		"Right Arm",
		"Left Leg",
		"Right Leg",
		"Torso",
	],
	Clothing: ["Shirts", "Pants", "T-Shirts"],
	Outfits: ["Saved outfits", "Packages"],
	Recent: ["All", "Equipped", "Bought"],
})

export function itemsIn(assets: Asset[], category: string): Asset[] {
	const type = characterTabTypes[category]
	if (category === "Body colours" || category === "Saved outfits") return []
	if (type) return assets.filter(asset => asset.type === type)
	const time = (asset: Asset): number =>
		category === "Bought"
			? (asset.bought ?? 0)
			: category === "Equipped"
				? (asset.equipped ?? 0)
				: Math.max(asset.bought ?? 0, asset.equipped ?? 0)
	return assets
		.filter(asset => time(asset) > 0)
		.sort((a, b) => time(b) - time(a) || a.id - b.id)
}

export function wornItems(
	assets: Asset[],
	packages: Map<number, number[]>
): Asset[] {
	const contained = new Set(
		assets
			.filter(a => a.type === 32 && a.wearing)
			.flatMap(a => packages.get(a.id) ?? [])
	)
	return assets.filter(a => a.wearing && !contained.has(a.id))
}
