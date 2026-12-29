import { invalid, redirect } from "@sveltejs/kit"
import { type } from "arktype"
import { balance, prices } from "economy/api"
import { User } from "economy/types"
import { m } from "#lib/paraglide/messages.js"
import { authorise } from "#lib/server/auth.ts"
import { createGame } from "#lib/server/createGame.ts"
import {
	InsufficientPlaceFundsError,
	PlaceLimitReachedError,
} from "#lib/server/placeFile.ts"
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
	price: "string",
	"privateServer?": "boolean",
})

export const formData: ClientForm<typeof schema.infer> = form(
	schema,
	async (
		{ maxPlayers, clientVersion, privateServer, name, description, price },
		issues
	) => {
		const { fetch: f, locals } = getRequestEvent()
		const { user } = await authorise(locals)

		const nname = name.trim()
		if (!nname) return issues.name(m.place_name_required())
		const ndescription = description.trim()
		if (!ndescription)
			return issues.description(m.place_description_required())

		const [{ issue, limit }, fees, funds] = await Promise.all([
			placeAvailability(f, user),
			prices(f),
			balance(f, new User(user.id)),
		])
		if (issue) invalid(issues(issue))
		if (!fees.ok) invalid(issues(m.studio_price_unavailable()))
		if (price !== fees.value.placePrice.toString())
			invalid(issues(m.place_price_changed()))
		if (!funds.ok) invalid(issues(m.economy_balance_unavailable()))
		if (funds.value < fees.value.placePrice)
			invalid(issues(m.place_insufficient_funds()))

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
			if (err instanceof InsufficientPlaceFundsError)
				invalid(issues(m.place_insufficient_funds()))
			if (err instanceof PlaceLimitReachedError && limit !== undefined)
				return issues(m.place_creation_limit({ limit }))
			console.error("Failed to provision place", err)
			return issues(m.place_creation_failed())
		}

		redirect(302, `/place/${game.id}/${encode(nname)}`)
	}
)
