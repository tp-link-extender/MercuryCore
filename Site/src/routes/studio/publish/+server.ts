import { createHash } from "node:crypto"
import { error } from "@sveltejs/kit"
import { ownsOne, prices } from "economy/api"
import { Place, User } from "economy/types"
import { m } from "#lib/paraglide/messages.js"
import { createGame, InvalidPlaceUploadError } from "#lib/server/createGame.ts"
import { publicationOf } from "#lib/server/db/places.ts"
import {
	InsufficientPlaceFundsError,
	PlaceLimitReachedError,
} from "#lib/server/placeFile.ts"
import { placeAvailability } from "#lib/server/placeLimit.ts"
import { assetNameTest, maxPlayersTest } from "#lib/typeTests.ts"
import { gallery } from "../places/gallery.ts"
import type { RequestEvent } from "./$types"
import { studioUpload, studioVersion } from "./upload.ts"

export const GET = (event: RequestEvent): Promise<Response> =>
	gallery(event, "publish")

const published = ({
	id,
	name,
	privacyFailed,
}: Awaited<ReturnType<typeof createGame>>): Response =>
	new Response(String(id), {
		headers: {
			"cache-control": "private, no-store",
			"x-studio-place-name": encodeURIComponent(name),
			"x-studio-privacy-failed": String(privacyFailed),
		},
		status: 201,
	})

export async function POST(event: RequestEvent): Promise<Response> {
	const { user } = studioUpload(event, true)
	const version = studioVersion(event.request)
	const form = await event.request.formData()
	const file = form.get("file")
	const settings = form.get("settings")
	if (!(file instanceof File) || typeof settings !== "string")
		error(400, m.client_missing_place_or_settings())
	if (file.size > 100e6) error(413, m.client_place_too_large())
	const fields = new URLSearchParams(settings)
	const publicationId = fields.get("publicationId") ?? ""
	if (!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(publicationId))
		error(400, m.studio_publication_invalid())
	const name = fields.get("name")?.trim() ?? ""
	const description = fields.get("description")?.trim() ?? ""
	const maxPlayers = Number(fields.get("maxPlayers"))
	if (
		!assetNameTest.allows(name) ||
		!description ||
		description.length > 1000 ||
		!maxPlayersTest.allows(maxPlayers)
	)
		error(400, m.client_invalid_game_settings())
	const publicationKey = `${user.id}:${publicationId}`
	const hash = createHash("sha256").update(
		JSON.stringify([version, settings])
	)
	for await (const chunk of file.stream()) hash.update(chunk)
	const publicationHash = hash.digest("hex")
	const privateServer = fields.has("privateServer")

	// The unique key is reserved with the private place before Economy is called.
	async function previousPublication(): Promise<Response | undefined> {
		const place = await publicationOf(publicationKey)
		if (!place) return
		if (place.deleted || place.publicationHash !== publicationHash)
			error(409, m.studio_publication_changed())
		const owned = await ownsOne(
			event.fetch,
			new User(user.id),
			new Place(place.id)
		)
		if (!owned.ok) error(503, m.studio_publication_pending())
		if (!owned.value) error(409, m.studio_publication_pending())
		return published({
			id: place.id,
			name: place.name,
			privacyFailed: !privateServer && place.privateServer,
		})
	}

	const previous = await previousPublication()
	if (previous) return previous
	const { issue, limit } = await placeAvailability(event.fetch, user)
	if (issue) error(limit === undefined ? 503 : 409, issue)
	const price = await prices(event.fetch)
	if (!price.ok || String(price.value.placePrice) !== fields.get("price"))
		error(409, m.client_check_current_price())
	try {
		const game = await createGame(
			event.fetch,
			user,
			{
				clientVersion: version,
				description,
				maxPlayers,
				name,
				privateServer,
			},
			{ file, publicationHash, publicationKey }
		)
		return published(game)
	} catch (err) {
		if (err instanceof InsufficientPlaceFundsError)
			error(402, m.place_insufficient_funds())
		if (err instanceof PlaceLimitReachedError && limit !== undefined)
			error(409, m.place_creation_limit({ limit }))
		if (err instanceof InvalidPlaceUploadError)
			error(422, m.client_invalid_place_file())
		// A simultaneous request may have reserved the key since the first lookup.
		const existing = await previousPublication()
		if (existing) return existing
		throw err
	}
}
