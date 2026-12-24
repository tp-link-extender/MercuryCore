import { redirect } from "@sveltejs/kit"
import { type } from "arktype"
import { m } from "#lib/paraglide/messages.js"
import { authorise } from "#lib/server/auth.ts"
import { createGame } from "#lib/server/createGame.ts"
import { PlaceLimitReachedError } from "#lib/server/placeFile.ts"
import { placeAvailability } from "#lib/server/placeLimit.ts"
import { maxPlayersTest } from "#lib/typeTests.ts"
import { encode } from "#lib/urlName.ts"
import type { ClientForm } from "#lib/validate.ts"
import { form, getRequestEvent } from "$app/server"
import clientVersions from "./clientVersions"

const schema = type({
	clientVersion: type.enumerated(...clientVersions).configure({
		problem: () => m.place_client_version_invalid(),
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
		if (!nname) return issues.name(m.place_name_required())
		const ndescription = description.trim()
		if (!ndescription)
			return issues.description(m.place_description_required())

		const { issue, limit } = await placeAvailability(f, user)
		if (issue) return issues(issue)

		let game: Awaited<ReturnType<typeof createGame>>
		try {
			game = await createGame(f, user, {
				clientVersion,
				description: ndescription,
				maxPlayers,
				name: nname,
				privateServer,
			})
		} catch (err) {
			if (err instanceof PlaceLimitReachedError && limit !== undefined)
				return issues(m.place_creation_limit({ limit }))
			console.error("Failed to provision place", err)
			return issues(m.place_creation_failed())
		}

		redirect(302, `/place/${game.id}/${encode(nname)}`)
	}
)
