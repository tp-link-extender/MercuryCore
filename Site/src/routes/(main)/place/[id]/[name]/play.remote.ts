import fs from "node:fs"
import { error, invalid, redirect } from "@sveltejs/kit"
import { type } from "arktype"
import { Place as EconPlace } from "economy/types"
import { compatibleDevice, isMobileRequest } from "#lib/launcher.ts"
import { m } from "#lib/paraglide/messages.js"
import { authorise } from "#lib/server/auth.ts"
import { placeFull } from "#lib/server/db/places.ts"
import { startPlaying } from "#lib/server/db/playing.ts"
import {
	economyConnFailedMessage,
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
	tooManyRequestsMessage,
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

async function playablePlace(
	id: string,
	privateTicket: string
): Promise<Awaited<ReturnType<typeof findPlace>> & { mobile: boolean }> {
	const access = await findPlace(id, privateTicket)
	const { place, user } = access
	if (place.joinsDisabled && user.permissionLevel < 3)
		error(403, m.place_unavailable())
	const mobile = isMobileRequest(getRequestEvent().request)
	if (!compatibleDevice(place, mobile)) error(403, m.place_not_compatible())
	return { ...access, mobile }
}

export const join = command(playSchema, async ({ id, privateTicket }) => {
	const { placeR, user, place, mobile } = await playablePlace(
		id,
		privateTicket
	)
	const userR = Record("user", user.id)

	// Every claimed ticket is kept forever
	if (ratelimitKey("join", user.id, 600, 30))
		error(429, tooManyRequestsMessage())

	// Only for telling the user early: the slot is taken when the client claims the ticket
	if (await placeFull(placeR, userR)) return { full: true }

	const ticket = await startPlaying(
		placeR,
		userR,
		place.privateServer ? place.privateTicket : null,
		mobile
	)
	if (!ticket) redirect(302, "/moderation")

	return { full: false, ticket }
})

export const start = command(playSchema, async ({ id, privateTicket }) => {
	const { fetch: f, getClientAddress } = getRequestEvent()
	const { place, placeId, user } = await playablePlace(id, privateTicket)

	// check for existence of a place file
	const placeFile = `../data/places/${placeId}`
	if (!fs.existsSync(placeFile)) error(404, m.place_file_not_found())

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
				error(429, tooManyRequestsMessage())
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
	error(500, m.place_server_start_failed())
})

export const closeForm: ClientForm<typeof closeSchema.inferIn> = form(
	closeSchema,
	async ({ id }, issues) => {
		const { fetch: f, locals } = getRequestEvent()
		const { user } = await authorise(locals)
		const placeId = Number(id)

		if (!Number.isSafeInteger(placeId)) error(404, m.place_not_found())
		if (user.permissionLevel < 4) {
			const owns = await ownsItem(f, user.id, new EconPlace(placeId))
			if (!owns.ok) error(500, economyConnFailedMessage())
			if (!owns.value) error(403, m.place_server_close_forbidden())
		}

		const res = await closeGameserver(f, placeId)
		if (!res.ok) {
			console.error(
				"Failed to close dedicated gameserver for id",
				placeId,
				res.msg
			)
			invalid(issues(m.place_server_close_failed()))
		}
		return { success: m.place_server_closed() }
	}
)
