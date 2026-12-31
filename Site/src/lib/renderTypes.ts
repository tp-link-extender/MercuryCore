export type RenderType =
	| "Clothing"
	| "Avatar"
	| "Preview"
	| "Place"
	| "Model"
	| "Mesh"
	| "Package"
	| "Head"
	| "Torso"
	| "LeftArm"
	| "RightArm"
	| "LeftLeg"
	| "RightLeg"

// Asset types that render as a model, clothing item or close-up of a body part
const assetRenderTypes: Readonly<{ [_: number]: RenderType }> = Object.freeze({
	4: "Mesh",
	8: "Model",
	10: "Model",
	11: "Clothing",
	12: "Clothing",
	17: "Head",
	19: "Model",
	27: "Torso",
	28: "RightArm",
	29: "LeftArm",
	30: "LeftLeg",
	31: "RightLeg",
})

/**
 * Finds the render type for an asset from its type.
 * @param packages Whether packages render on their own, which they do not when rendered as part of creating them.
 */
export const renderTypeOf = (
	type: number,
	packages = true
): RenderType | undefined =>
	type === 32 && packages ? "Package" : assetRenderTypes[type]

export const canRerenderAsset = (
	level: number,
	asset: { type: number; visibility: string }
): boolean =>
	level >= 5 &&
	!!renderTypeOf(asset.type) &&
	asset.visibility !== "Moderated" &&
	(asset.type !== 10 || asset.visibility === "Visible")
