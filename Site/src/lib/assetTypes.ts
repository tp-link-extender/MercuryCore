const types = Object.freeze({
	1: "Image",
	2: "T-Shirt",
	3: "Audio",
	4: "Mesh",
	5: "Script",
	8: "Hat",
	10: "Model",
	11: "Shirt",
	12: "Pants",
	13: "Decal",
	16: "Avatar",
	17: "Head",
	18: "Face",
	19: "Gear",
	24: "Animation",
	25: "Arms",
	26: "Legs",
	27: "Torso",
	28: "Right Arm",
	29: "Left Arm",
	30: "Left Leg",
	31: "Right Leg",
	32: "Package",
	35: "App",
	37: "Code",
	38: "Plugin",
	42: "Face Accessory",
} as { [_: number]: string })

export default types
export const typeToNumber: { [_: string]: number } = Object.fromEntries(
	Object.entries(types).map(([key, value]) => [value, Number(key)])
)

/** Catalog browse tabs, by label. Shared entries must agree with characterTabTypes (enforced by test). */
export const catalogTabTypes: { [_: string]: number } = Object.freeze({
	Faces: 18,
	Gear: 19,
	Hats: 8,
	Heads: 17,
	Packages: 32,
	Pants: 12,
	Shirts: 11,
	"T-Shirts": 2,
})

/** Library tabs in sidebar order, with the default first. */
export const libraryTabs = Object.freeze([
	"Decals",
	"Models",
	"Meshes",
	"Audio",
	"Scripts",
] as const)

/** Library browse tabs, by label. */
export const libraryTabTypes: { [_: string]: number } = Object.freeze({
	Audio: 3,
	Decals: 13,
	Meshes: 4,
	Models: 10,
	Scripts: 5,
})

/** Inventory and profile tabs in display order, with the default first. */
export const inventoryTabs = Object.freeze([
	"Hats",
	"Faces",
	"Heads",
	"Packages",
	"Shirts",
	"Pants",
	"T-Shirts",
	"Gear",
	"Decals",
	"Audio",
	"Models",
	"Meshes",
	"Scripts",
] as const)

export const inventoryTabTypes: { [_: string]: number } = Object.freeze({
	Decals: libraryTabTypes.Decals,
	...catalogTabTypes,
	Audio: libraryTabTypes.Audio,
	Meshes: libraryTabTypes.Meshes,
	Models: libraryTabTypes.Models,
	Scripts: libraryTabTypes.Scripts,
})

/** Character wardrobe tabs, by label: the catalog tabs the character can wear, plus body parts. */
export const characterTabTypes: { [_: string]: number } = Object.freeze({
	Faces: 18,
	Gear: 19,
	Hats: 8,
	Heads: 17,
	"Left Arm": 29,
	"Left Leg": 30,
	Packages: 32,
	Pants: 12,
	Recent: 0,
	"Right Arm": 28,
	"Right Leg": 31,
	Shirts: 11,
	"T-Shirts": 2,
	Torso: 27,
})

/** The character tabs grouped under Body parts. */
export const bodyPartTabTypes: { [_: string]: number } = Object.freeze({
	Faces: 18,
	Heads: 17,
	"Left Arm": 29,
	"Left Leg": 30,
	"Right Arm": 28,
	"Right Leg": 31,
	Torso: 27,
})
