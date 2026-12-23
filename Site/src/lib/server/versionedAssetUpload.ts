import {
	audioUploadMaxBytes,
	audioUploadTooLarge,
	audioUploadTooLong,
} from "#lib/audioUpload.ts"
import { formatNumber } from "#lib/i18n.ts"
import { meshUploadMaxBytes, meshUploadTooLarge } from "#lib/meshUpload.ts"
import { modelUploadMaxBytes, modelUploadTooLarge } from "#lib/modelUpload.ts"
import { m } from "#lib/paraglide/messages.js"
import {
	scriptUploadMaxBytes,
	scriptUploadTooLarge,
} from "#lib/scriptUpload.ts"
import {
	type AssetCheck,
	type AssetPublication,
	createVersionedAsset,
	recordVersionedReupload,
	restoreVersionedReupload,
} from "./db/catalog.ts"
import { validateMeshUpload } from "./meshUpload.ts"
import { validateModelUpload } from "./modelUpload.ts"
import {
	type AudioUploadPreparation,
	prepareAudioUpload,
} from "./prepareAudioUpload.ts"
import requestRender, { queueMeshThumbnail } from "./requestRender.ts"
import { scriptUploadProblem } from "./scriptUpload.ts"
import {
	publishNewStagedAssets,
	publishStagedAsset,
	withStagedAsset,
} from "./stagedAssetFile.ts"

const uploadTypes = Object.freeze({
	3: {
		changed: m.audio_reupload_changed,
		failed: m.audio_upload_failed,
		maxBytes: audioUploadMaxBytes,
		tooLarge: audioUploadTooLarge,
	},
	4: {
		changed: m.mesh_reupload_changed,
		failed: m.mesh_upload_failed,
		maxBytes: meshUploadMaxBytes,
		tooLarge: meshUploadTooLarge,
	},
	5: {
		changed: m.script_reupload_changed,
		failed: m.script_upload_failed,
		maxBytes: scriptUploadMaxBytes,
		tooLarge: scriptUploadTooLarge,
	},
	10: {
		changed: m.model_reupload_changed,
		failed: m.model_upload_failed,
		maxBytes: modelUploadMaxBytes,
		tooLarge: modelUploadTooLarge,
	},
})

export type VersionedUploadType = keyof typeof uploadTypes

export const isVersionedUploadType = (
	type: number
): type is VersionedUploadType => Object.hasOwn(uploadTypes, type)

export function uploadSizeProblem(
	type: number,
	size: number
): string | undefined {
	if (!size) return m.catalog_upload_required()
	if (isVersionedUploadType(type))
		return size > uploadTypes[type].maxBytes
			? uploadTypes[type].tooLarge()
			: undefined
	if (size > 20e6)
		return m.catalog_upload_too_large({ maxMB: formatNumber(20) })
}

export const versionedUploadFailed = (type: VersionedUploadType): string =>
	uploadTypes[type].failed()

export const versionedReuploadChanged = (type: VersionedUploadType): string =>
	uploadTypes[type].changed()

function audioUploadProblem(
	result: Extract<AudioUploadPreparation, { ok: false }>
): string {
	if (result.reason === "tooLarge") return audioUploadTooLarge()
	if (result.reason === "tooLong") return audioUploadTooLong()
	if (result.reason === "unavailable" || result.reason === "conversionFailed")
		return m.audio_upload_conversion_failed()
	return m.audio_upload_invalid()
}

export async function prepareVersionedUpload(
	type: VersionedUploadType,
	file: File,
	bytes: ArrayBuffer
): Promise<{ ok: true; bytes: ArrayBuffer } | { ok: false; problem: string }> {
	if (type === 3) {
		const prepared = await prepareAudioUpload(bytes)
		return prepared.ok
			? prepared
			: { ok: false, problem: audioUploadProblem(prepared) }
	}
	if (type === 4 && !validateMeshUpload(bytes))
		return { ok: false, problem: m.mesh_upload_invalid() }
	if (type === 5) {
		const problem = scriptUploadProblem(file, bytes)
		if (problem) return { ok: false, problem }
	}
	if (type === 10 && !validateModelUpload(bytes))
		return { ok: false, problem: m.model_upload_invalid() }
	return { bytes, ok: true }
}

export async function renderVersionedAsset(
	f: typeof fetch,
	type: VersionedUploadType,
	id: number,
	version: string,
	visibility: string
): Promise<void> {
	if (type === 4) queueMeshThumbnail(f, id, version)
	if (type === 10 && visibility === "Visible")
		try {
			await requestRender(f, "Model", id)
		} catch (error) {
			console.error("Model rendering failed", error)
		}
}

/** Stage the prepared file before requesting an Economy source. */
export const createVersionedUpload = (
	f: typeof fetch,
	bytes: ArrayBuffer,
	createId: () => Promise<number | undefined>,
	details: {
		assetType: VersionedUploadType
		description?: string
		forSale?: boolean
		name: string
		price: number
		publication?: AssetPublication
		visibility: string
	}
): Promise<number | undefined> =>
	withStagedAsset(bytes, async staged => {
		const id = await createId()
		if (id === undefined) return
		const stored = await publishNewStagedAssets(
			[{ id, resume: details.publication !== undefined, staged }],
			() =>
				createVersionedAsset({
					...details,
					id,
					version: staged.version,
				})
		)
		if (!stored) return
		await renderVersionedAsset(
			f,
			details.assetType,
			id,
			staged.version,
			details.visibility
		)
		return id
	})

/** Replace only the file and moderation state that the caller authorised. */
export function replaceVersionedUpload(
	f: typeof fetch,
	assetId: number,
	asset: AssetCheck,
	assetType: VersionedUploadType,
	bytes: ArrayBuffer,
	upload: Pick<
		Parameters<typeof recordVersionedReupload>[0],
		"user" | "asset" | "note"
	>,
	visibility: string
): Promise<boolean> {
	return withStagedAsset(bytes, async staged => {
		const stored = await publishStagedAsset(
			assetId,
			staged,
			version =>
				recordVersionedReupload({
					...upload,
					assetType,
					expectedName: asset.name,
					expectedVersion: asset.fileVersion,
					expectedVisibility: asset.visibility,
					version,
					visibility,
				}),
			failedVersion =>
				restoreVersionedReupload({
					asset: upload.asset,
					assetType,
					expectedVersion: failedVersion,
					expectedVisibility: visibility,
					version: asset.fileVersion,
					visibility: asset.visibility,
				})
		)
		if (stored)
			await renderVersionedAsset(
				f,
				assetType,
				assetId,
				staged.version,
				visibility
			)
		return stored
	})
}
