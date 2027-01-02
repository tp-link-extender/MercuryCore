import { createStarterPlace } from "economy/api"
import { Place, User } from "economy/types"
import { finishStarterPlace } from "./db/accounts.ts"
import { toRawId } from "./recordId.ts"
import { queuePlaceThumbnail } from "./requestRender.ts"
import { Record, type RecordId } from "./surreal.ts"

/** Keep the reservation for a retry if Economy cannot confirm ownership. */
export async function grantStarterPlace(
	f: typeof fetch,
	user: RecordId<"user">,
	place: RecordId<"place">
): Promise<boolean> {
	const id = Number(place.id)
	try {
		const outcome = await createStarterPlace(
			f,
			new User(toRawId(user.id)),
			new Place(id)
		)
		if (outcome !== "done") throw new Error(outcome)
		await finishStarterPlace(user, place)
		queuePlaceThumbnail(f, id)
		return true
	} catch (error) {
		console.error("Failed to grant starter place", id, error)
		return false
	}
}

export const ensureStarterPlace = async (
	f: typeof fetch,
	user: SessionUser
): Promise<boolean> =>
	!user.pendingStarterPlace ||
	grantStarterPlace(
		f,
		Record("user", user.id),
		Record("place", user.pendingStarterPlace)
	)
