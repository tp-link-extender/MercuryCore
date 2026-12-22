import { error } from "@sveltejs/kit"
import {
	audioResponse,
	audioVersionMatches,
	readAudioFile,
} from "#lib/server/audioDelivery.ts"
import { authorise } from "#lib/server/auth.ts"
import { assetFind } from "#lib/server/db/catalog.ts"
import { assetOwner } from "#lib/server/economy.ts"
import { isPublishingAsset } from "#lib/server/stagedAssetFile.ts"
import type { RequestEvent } from "./$types"

export async function GET({
	fetch: f,
	locals,
	params,
	request,
	url,
}: RequestEvent): Promise<Response> {
	const { user } = await authorise(locals)
	const id = Number(params.id)
	const asset = await assetFind(id)
	const expectedVersion = url.searchParams.get("version")
	if (
		isPublishingAsset(id) ||
		asset?.type !== 3 ||
		(asset.visibility !== "Visible" && asset.visibility !== "Pending") ||
		(expectedVersion !== null &&
			expectedVersion !== (asset.fileVersion ?? "legacy"))
	)
		error(404, "Not Found")

	let pendingAccess = user.permissionLevel >= 3
	if (asset.visibility === "Pending" && !pendingAccess) {
		const owner = await assetOwner(f, id, asset.type)
		pendingAccess = owner.ok && owner.value?.id === user.id
		if (!pendingAccess) error(404, "Not Found")
	}

	const bytes = await readAudioFile(id)
	if (!bytes) error(404, "Not Found")
	const current = await assetFind(id)
	if (
		isPublishingAsset(id) ||
		current?.type !== 3 ||
		current.fileVersion !== asset.fileVersion ||
		(current.visibility !== "Visible" &&
			(current.visibility !== "Pending" || !pendingAccess)) ||
		!audioVersionMatches(bytes, current.fileVersion, expectedVersion)
	)
		error(404, "Not Found")

	return audioResponse(request, bytes)
}

export const HEAD = GET
