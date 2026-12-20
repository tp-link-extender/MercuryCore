import { redirect } from "@sveltejs/kit"
import { type } from "arktype"
import { createPlaceAt } from "economy/api"
import { Place, User } from "economy/types"
import { m } from "#lib/paraglide/messages.js"
import { authorise } from "#lib/server/auth.ts"
import {
	createPlaceRecord,
	discardPlaceRecord,
	setPlacePrivacy,
} from "#lib/server/db/places.ts"
import filter from "#lib/server/filter.ts"
import { provisionBaseplate } from "#lib/server/placeFile.ts"
import { maxPlayersTest } from "#lib/typeTests.ts"
import { encode } from "#lib/urlName.ts"
import type { ClientForm } from "#lib/validate.ts"
import { form, getRequestEvent } from "$app/server"
import clientVersions from "./clientVersions"

const schema = type({
	clientVersion: type.enumerated(...clientVersions).configure({
		problem: "must be a valid client version",
	}),
	description: "string <= 1000",
	maxPlayers: maxPlayersTest.default(10),
	name: "3 <= string <= 50",
	"privateServer?": "boolean",
})

export const formData: ClientForm<typeof schema.infer> = form(
	schema,
	async (
		{ maxPlayers, clientVersion, privateServer, name, description },
		issues
	) => {
		const { fetch: f, locals } = getRequestEvent()
		const { user } = await authorise(locals)

		const nname = name.trim()
		if (!nname) return issues.name("Place must have a name")
		const ndescription = description.trim()
		if (!ndescription)
			return issues.description("Place must have a description")

		let id: number
		try {
			id = await provisionBaseplate(
				clientVersion,
				placeId =>
					createPlaceRecord({
						clientVersion: Number(clientVersion),
						description: filter(ndescription),
						id: placeId,
						maxPlayers,
						name: filter(nname),
					}),
				placeId =>
					createPlaceAt(f, new User(user.id), new Place(placeId)),
				discardPlaceRecord
			)
		} catch (err) {
			console.error("Failed to provision place", err)
			return issues(m.place_creation_failed())
		}

		// A paid place is already playable by its owner, even if publication fails.
		if (!privateServer)
			await setPlacePrivacy(id, false).catch((err: unknown) => {
				console.error(
					`Place ${id} was created but remains private`,
					err
				)
			})

		redirect(302, `/place/${id}/${encode(nname)}`)
	}
)
