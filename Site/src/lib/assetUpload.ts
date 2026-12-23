import { audioUploadAccept, audioUploadHelp } from "#lib/audioUpload.ts"
import { meshUploadAccept, meshUploadHelp } from "#lib/meshUpload.ts"
import { modelUploadAccept, modelUploadHelp } from "#lib/modelUpload.ts"
import { scriptUploadAccept, scriptUploadHelp } from "#lib/scriptUpload.ts"

interface UploadOptions {
	accept: string
	help: string
}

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
