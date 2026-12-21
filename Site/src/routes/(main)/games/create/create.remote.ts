import { redirect } from "@sveltejs/kit"
import { type } from "arktype"
import { m } from "#lib/paraglide/messages.js"
import { authorise } from "#lib/server/auth.ts"
import { createGame } from "#lib/server/createGame.ts"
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
			const game = await createGame(f, user.id, {
				clientVersion,
				description: ndescription,
				name: nname,
				maxPlayers,
				privateServer,
			})
			id = game.id
		} catch (err) {
			console.error("Failed to provision place", err)
			return issues(m.place_creation_failed())
		}

		redirect(302, `/place/${id}/${encode(nname)}`)
	}
)
