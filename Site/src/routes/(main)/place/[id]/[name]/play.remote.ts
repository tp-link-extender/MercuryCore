import fs from "node:fs"
import { error } from "@sveltejs/kit"
import { type } from "arktype"
import { Place as EconPlace } from "economy/types"
import { authorise } from "#lib/server/auth.ts"
import { placeFull } from "#lib/server/db/places.ts"
import { startPlaying } from "#lib/server/db/playing.ts"
import {
	economyConnFailed,
	ownsItem,
	type ReturnErr,
} from "#lib/server/economy.ts"
import {
	closeGameserver,
	listGameservers,
	startGameserver,
} from "#lib/server/orbiter.ts"
import {
	ratelimited,
	ratelimitKey,
	tooManyRequests,
} from "#lib/server/ratelimit.ts"
import { Record } from "#lib/server/surreal.ts"
import { idTest } from "#lib/typeTests.ts"
import type { ClientForm } from "#lib/validate.ts"
import { command, form, getRequestEvent } from "$app/server"
import { findPlace } from "./findPlace.ts"

const playSchema = type({
	id: idTest,
	privateTicket: "string",
})

const closeSchema = type({
	id: idTest,
})

const pendingStarts = new Map<number, Promise<ReturnErr>>()

export const join = command(playSchema, async ({ id, privateTicket }) => {
	const { placeR, user } = await findPlace(id, privateTicket)
	const userR = Record("user", user.id)

	// Every claimed ticket is kept, and slows down finding the status of the user and the players of the place
	if (ratelimitKey("join", user.id, 600, 30)) error(429, tooManyRequests)

	// Only for telling the user early: the slot is taken when the client claims the ticket
	if (await placeFull(placeR, userR)) return { full: true }

	const ticket = await startPlaying(placeR, userR)

	return { full: false, ticket }
})

export const start = command(playSchema, async ({ id, privateTicket }) => {
	const { fetch: f, getClientAddress } = getRequestEvent()
	const { place, placeId, user } = await findPlace(id, privateTicket)

	// check for existence of a place file
	const placeFile = `../data/places/${placeId}`
	if (!fs.existsSync(placeFile)) error(404, "Place file not found")

	// Share an actual start for this place with other players requesting it
	let request = pendingStarts.get(placeId)
	if (!request) {
		const limited =
			ratelimited("serverstart", getClientAddress, 20) ||
			ratelimitKey("serverstart", user.id, 20)
		if (limited) {
			const servers = await listGameservers(f)
			if (
				servers.ok &&
				servers.value.some(([runningId]) => runningId === placeId)
			)
				return
			request = pendingStarts.get(placeId)
			if (!request) {
				console.warn(
					"Dedicated gameserver start rate limited for id",
					placeId
				)
				error(429, tooManyRequests)
			}
		} else {
			console.log("Requesting dedicated gameserver for id", placeId)
			request = startGameserver(f, placeId, place.clientVersion)
			pendingStarts.set(placeId, request)
		}
	}

	const res = await request
	if (pendingStarts.get(placeId) === request) pendingStarts.delete(placeId)
	if (res.ok) return

	console.error(
		"Failed to start dedicated gameserver for id",
		placeId,
		res.msg
	)
	error(500, "Failed to start dedicated server")
})

export const closeForm: ClientForm<typeof closeSchema.inferIn> = form(
	closeSchema,
	async ({ id }) => {
		const { fetch: f, locals } = getRequestEvent()
		const { user } = await authorise(locals)
		const placeId = Number(id)

		// Not findPlace, as its private ticket check would hide private places from moderators
		if (user.permissionLevel < 4) {
			const owns = await ownsItem(f, user.id, new EconPlace(placeId))
			if (!owns.ok) error(500, economyConnFailed)
			if (!owns.value)
				error(403, "You do not have permission to close this server.")
		}

		const res = await closeGameserver(f, placeId)
		if (!res.ok) {
			console.error(
				"Failed to close dedicated gameserver for id",
				placeId,
				res.msg
			)
			error(500, "Failed to close dedicated server")
		}
		return { success: "Server closed" }
	}
)
