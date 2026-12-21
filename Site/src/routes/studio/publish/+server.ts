import { error } from "@sveltejs/kit"
import { prices } from "economy/api"
import { createGame, InvalidPlaceUpload } from "#lib/server/createGame.ts"
import { maxPlayersTest } from "#lib/typeTests.ts"
import { gallery } from "../places/gallery.ts"
import type { RequestEvent } from "./$types"
import { studioUpload } from "./upload.ts"

export const GET = (event: RequestEvent): Promise<Response> =>
	gallery(event, "publish")

export async function POST(event: RequestEvent): Promise<Response> {
	const { user, version } = studioUpload(event, true)
	if (!version) error(400, "Missing Studio version")
	const form = await event.request.formData()
	const file = form.get("file")
	const settings = form.get("settings")
	if (!(file instanceof File) || typeof settings !== "string")
		error(400, "Missing place or settings")
	if (file.size > 100e6) error(413, "Place exceeds 100 MB")
	const fields = new URLSearchParams(settings)
	const name = fields.get("name")?.trim() ?? ""
	const description = fields.get("description")?.trim() ?? ""
	const maxPlayers = Number(fields.get("maxPlayers"))
	if (
		name.length < 3 ||
		name.length > 50 ||
		!description ||
		description.length > 1000 ||
		!maxPlayersTest.allows(maxPlayers)
	)
		error(400, "Invalid game settings")
	const price = await prices(event.fetch)
	if (!price.ok || String(price.value.placePrice) !== fields.get("price"))
		error(409, "Check the current price before creating a game")
	try {
		const game = await createGame(
			event.fetch,
			user.id,
			{
				clientVersion: version,
				description,
				maxPlayers,
				name,
				privateServer: fields.has("privateServer"),
			},
			file
		)
		return new Response(String(game.id), {
			headers: {
				"cache-control": "private, no-store",
				"x-studio-place-name": encodeURIComponent(game.name),
				"x-studio-privacy-failed": String(game.privacyFailed),
			},
			status: 201,
		})
	} catch (err) {
		if (err instanceof InvalidPlaceUpload) error(422, "Invalid place file")
		throw err
	}
}
