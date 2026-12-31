import types from "#lib/assetTypes.ts"
import { audioUploadAccept, audioUploadHelp } from "#lib/audioUpload.ts"
import { formatNumber } from "#lib/i18n.ts"
import { meshUploadAccept, meshUploadHelp } from "#lib/meshUpload.ts"
import { modelUploadAccept, modelUploadHelp } from "#lib/modelUpload.ts"
import { m } from "#lib/paraglide/messages.js"
import { scriptUploadAccept, scriptUploadHelp } from "#lib/scriptUpload.ts"

interface UploadOptions {
	accept: string
	help: string
}

// Hats, gear, animations, heads and limbs accept either a model or a mesh.
export const modelFileTypes: ReadonlySet<number> = new Set([
	8, 17, 19, 24, 25, 26, 27, 28, 29, 30, 31, 42,
])

export function assetUploadOptions(
	type: string | undefined
): UploadOptions | undefined {
	if (type === "Audio")
		return { accept: audioUploadAccept, help: audioUploadHelp() }
	if (type === "Mesh")
		return { accept: meshUploadAccept, help: meshUploadHelp() }
	if (type === "Script")
		return { accept: scriptUploadAccept, help: scriptUploadHelp() }
	if (type === "Model")
		return { accept: modelUploadAccept, help: modelUploadHelp() }
}

export function reuploadOptions(asset: {
	type: number
	imageAssetId: number | null
}): UploadOptions {
	const options = assetUploadOptions(types[asset.type])
	if (options) return options
	const maxMB = formatNumber(20)
	if (asset.imageAssetId || asset.type === 1)
		return { accept: "image/*", help: m.asset_image_formats({ maxMB }) }
	if (modelFileTypes.has(asset.type))
		return {
			accept: `${modelUploadAccept},.mesh,.xml`,
			help: m.asset_model_formats({ maxMB }),
		}
	return { accept: "", help: m.asset_max_file_size({ maxMB }) }
}
