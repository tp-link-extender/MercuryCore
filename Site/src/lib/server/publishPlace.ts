import { touchPlace } from "./db/places.ts"
import { closeAfterPlaceUpdate } from "./orbiter.ts"
import { savePlaceUpload } from "./placeFile.ts"
import { queuePlaceThumbnail } from "./requestRender.ts"

export async function publishPlace(
	f: typeof fetch,
	id: number,
	file: Blob,
	version?: "2013" | "2016"
): Promise<boolean> {
	if (!(await savePlaceUpload(id, file))) return false

	queuePlaceThumbnail(f, id)
	// The new file is already live. Always close the old server even if recording the time fails.
	try {
		await touchPlace(id, version)
	} catch (err) {
		console.error("Failed to record place publication", id, err)
		if (version) throw err
	} finally {
		await closeAfterPlaceUpdate(f, id)
	}
	return true
}
