import { assetFind } from "#lib/server/db/catalog.ts"
import {
	readScriptFile,
	scriptReviewMatches,
} from "#lib/server/scriptDelivery.ts"
import { decodeScriptSource } from "#lib/server/scriptUpload.ts"
import { isPublishingAsset } from "#lib/server/stagedAssetFile.ts"

export async function pendingScriptSource(
	id: number,
	version: string
): Promise<string | undefined> {
	if (!Number.isSafeInteger(id) || !/^[a-f0-9]{64}$/.test(version)) return
	if (isPublishingAsset(id)) return
	const asset = await assetFind(id)
	if (
		asset?.type !== 5 ||
		asset.visibility !== "Pending" ||
		asset.fileVersion !== version
	)
		return
	const bytes = await readScriptFile(id)
	if (
		!bytes ||
		!scriptReviewMatches(await assetFind(id), bytes, version) ||
		isPublishingAsset(id)
	)
		return
	return decodeScriptSource(bytes.buffer)
}
