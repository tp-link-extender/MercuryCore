import { createPlaceAt } from "economy/api"
import { Place, User } from "economy/types"
import {
	createPlaceRecord,
	discardPlaceRecord,
	setPlacePrivacy,
} from "./db/places.ts"
import filter from "./filter.ts"
import { provisionBaseplate, savePlaceUpload } from "./placeFile.ts"

interface GameSettings {
	clientVersion: "2013" | "2016"
	description: string
	maxPlayers: number
	name: string
	privateServer?: boolean
}

export async function createGame(
	f: typeof fetch,
	userId: string,
	settings: GameSettings,
	upload?: File
): Promise<{ id: number; name: string; privacyFailed: boolean }> {
	const name = filter(settings.name)
	const id = await provisionBaseplate(
		settings.clientVersion,
		async placeId => {
			// Prepare the owner's content before Economy can charge for the game.
			if (upload && !(await savePlaceUpload(placeId, upload)))
				throw new InvalidPlaceUpload()
			await createPlaceRecord({
				clientVersion: Number(settings.clientVersion),
				description: filter(settings.description),
				id: placeId,
				maxPlayers: settings.maxPlayers,
				name,
			})
		},
		placeId => createPlaceAt(f, new User(userId), new Place(placeId)),
		discardPlaceRecord
	)
	if (!settings.privateServer) {
		try {
			await setPlacePrivacy(id, false)
		} catch (err) {
			console.error(`Place ${id} was created but remains private`, err)
			return { id, name, privacyFailed: true }
		}
	}
	return { id, name, privacyFailed: false }
}

export class InvalidPlaceUpload extends Error {}
