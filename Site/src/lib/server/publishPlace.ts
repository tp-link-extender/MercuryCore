import { touchPlace } from "./db/places.ts"
import { closeAfterPlaceUpdate } from "./orbiter.ts"
import { savePlaceUpload } from "./placeFile.ts"

export async function publishPlace(
	f: typeof fetch,
	id: number,
	file: Blob
): Promise<boolean> {
	if (!(await savePlaceUpload(id, file))) return false

	// The new file is already live. Always close the old server even if recording the time fails.
	try {
		await touchPlace(id)
	} catch (err) {
		console.error("Failed to record publication time for place", id, err)
	}
	await closeAfterPlaceUpdate(f, id)
	return true
}
