import { placeFlagsOf } from "#lib/server/db/places.ts"
import { placeThumbnailPath } from "#lib/server/images.ts"

export async function pendingThumbnailFile(
	id: number,
	version: string
): Promise<Bun.BunFile | undefined> {
	if (!Number.isSafeInteger(id) || !version) return
	const place = await placeFlagsOf(id)
	if (
		!place?.customThumbnail ||
		place.thumbnailVisibility !== "Pending" ||
		place.thumbnailVersion !== version
	)
		return
	return Bun.file(placeThumbnailPath(id, version), { type: "image/png" })
}
