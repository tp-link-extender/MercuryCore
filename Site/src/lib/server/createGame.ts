import { createPlaceAt } from "economy/api"
import { Place, User } from "economy/types"
import {
	createPlaceRecord,
	discardPlaceRecord,
	setPlacePrivacy,
} from "./db/places.ts"
import filter from "./filter.ts"
import { provisionBaseplate, savePlaceUpload } from "./placeFile.ts"
import { hasUnlimitedPlaces } from "./placeLimit.ts"
import { queuePlaceThumbnail } from "./requestRender.ts"

interface GameSettings {
	clientVersion: "2013" | "2016"
	description: string
	maxPlayers: number
	name: string
	privateServer?: boolean
}

export async function createGame(
	f: typeof fetch,
	user: SessionUser,
	settings: GameSettings,
	upload?: { file: File; publicationKey: string; publicationHash: string }
): Promise<{ id: number; name: string; privacyFailed: boolean }> {
	const name = filter(settings.name)
	const id = await provisionBaseplate(
		settings.clientVersion,
		async placeId => {
			// Prepare the owner's content before Economy can charge for the game.
			if (upload && !(await savePlaceUpload(placeId, upload.file)))
				throw new InvalidPlaceUploadError()
			await createPlaceRecord({
				clientVersion: Number(settings.clientVersion),
				description: filter(settings.description),
				id: placeId,
				maxPlayers: settings.maxPlayers,
				name,
				publicationHash: upload?.publicationHash,
				publicationKey: upload?.publicationKey,
			})
		},
		placeId =>
			createPlaceAt(
				f,
				new User(user.id),
				new Place(placeId),
				hasUnlimitedPlaces(user)
			),
		discardPlaceRecord
	)
	queuePlaceThumbnail(f, id)
	if (!settings.privateServer)
		try {
			await setPlacePrivacy(id, "everyone")
		} catch (err) {
			console.error(`Place ${id} was created but remains private`, err)
			return { id, name, privacyFailed: true }
		}

	return { id, name, privacyFailed: false }
}

export class InvalidPlaceUploadError extends Error {
	override name = "InvalidPlaceUploadError"
}
