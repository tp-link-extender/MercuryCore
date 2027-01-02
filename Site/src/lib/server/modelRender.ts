import { typeToNumber } from "#lib/assetTypes.ts"
import { type LoadscriptValues, luaName } from "./loadscript.ts"

export function modelRenderValues(
	location: string,
	assetType: number | undefined
): LoadscriptValues {
	const crop =
		assetType === typeToNumber.Hat || assetType === typeToNumber.Gear
	return {
		CROP: luaName(crop ? "true" : "false"),
		MODEL_LOCATION: location,
	}
}
