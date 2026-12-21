import { placeInventory } from "economy/api"
import { User } from "economy/types"
import { m } from "#lib/paraglide/messages.js"

export const hasUnlimitedPlaces = (user: SessionUser): boolean =>
	user.permissionLevel >= 5

interface PlaceAvailability {
	ids?: number[]
	limit?: number
	issue?: string
}

export async function placeAvailability(
	f: typeof fetch,
	user: SessionUser,
	includePlaces = false
): Promise<PlaceAvailability> {
	const unlimited = hasUnlimitedPlaces(user)
	if (unlimited && !includePlaces) return {}

	const inventory = await placeInventory(f, new User(user.id))
	if (!inventory.ok)
		return unlimited ? {} : { issue: m.place_limit_unavailable() }

	const { ids, limit } = inventory.value
	if (unlimited) return { ids }
	return {
		ids,
		limit,
		issue:
			ids.length >= limit ? m.place_creation_limit({ limit }) : undefined,
	}
}
