import { modelUploadMaxBytes } from "#lib/modelUpload.ts"
import {
	assetVersionMatches,
	readAssetFile,
} from "#lib/server/assetDelivery.ts"
import { assetFind } from "#lib/server/db/catalog.ts"
import { isPublishingAsset } from "#lib/server/stagedAssetFile.ts"

/** Loads only the current model snapshot in the required moderation state. */
export async function readModelFile(
	id: number,
	visibility: "Pending" | "Visible",
	expectedVersion?: string
): Promise<Uint8Array<ArrayBuffer> | undefined> {
	if (isPublishingAsset(id)) return
	const bytes = await readAssetFile(id, modelUploadMaxBytes)
	if (!bytes) return
	const asset = await assetFind(id)
	if (
		!isPublishingAsset(id) &&
		asset?.type === 10 &&
		asset.visibility === visibility &&
		assetVersionMatches(bytes, asset.fileVersion, expectedVersion)
	)
		return bytes
}
