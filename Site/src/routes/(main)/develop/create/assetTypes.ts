// Hats are created by staff in the admin panel only, so they aren't listed here
const assetTypes = Object.freeze([
	"T-Shirt",
	"Shirt",
	"Pants",
	"Decal",
	"Face",
	"Audio",
	"Model",
	"Mesh",
	"Script",
] as const)

export default assetTypes

export const isClothing = (assetType: string): boolean =>
	assetType === "T-Shirt" || assetType === "Shirt" || assetType === "Pants"

export const canCreateAssetType = (
	assetType: string,
	permissionLevel: number
): boolean =>
	(assetTypes as readonly string[]).includes(assetType) &&
	(assetType !== "Face" || permissionLevel >= 3)
