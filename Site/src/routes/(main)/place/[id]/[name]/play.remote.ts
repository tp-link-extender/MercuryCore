import fs from "node:fs"
import { error } from "@sveltejs/kit"
import { type } from "arktype"
import { Place as EconPlace } from "economy/types"
import { authorise } from "#lib/server/auth.ts"
import { startPlaying } from "#lib/server/db/places.ts"
import { usesDedicated } from "#lib/server/dedicated.ts"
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
	ratelimit,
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

	// Invalidate all game sessions and create valid playing
	const ticket = await startPlaying(placeR, Record("user", user.id))

	return { ticket }
})

export const start = command(playSchema, async ({ id, privateTicket }) => {
	const { fetch: f, getClientAddress } = getRequestEvent()
	const { place, placeId, user } = await findPlace(id, privateTicket)

	// Self-hosted places don't use a dedicated server, so there's nothing to start
	if (!usesDedicated(place.dedicated)) return { dedicated: false }

	// check for existence of a place file
	const placeFile = `../data/places/${placeId}`
	if (!fs.existsSync(placeFile)) error(404, "Place file not found")

	// Share an actual start for this place with other players requesting it
	let request = pendingStarts.get(placeId)
	if (!request) {
		const limited =
			ratelimit("serverstart", getClientAddress, 20) ||
			ratelimitKey("serverstart", user.id, 20)
		if (limited) {
			const servers = await listGameservers(f)
			if (servers.ok && servers.value.some(([id]) => id === placeId))
				return { dedicated: true }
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
	if (res.ok) return { dedicated: true }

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
