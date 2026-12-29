import { bearerMatches } from "#lib/server/bearer.ts"
import {
	InvalidStoreRequestError,
	parseStoreRequest,
	storeFields,
} from "#lib/server/dataStore.ts"
import { closeStore, executeStore } from "#lib/server/db/dataStores.ts"
import { playerProfile } from "#lib/server/db/playerProfile.ts"
import { ratelimitKey } from "#lib/server/ratelimit.ts"
import { readLimited, TooLargeError } from "#lib/server/readLimited.ts"
import { ORBITER_KEY } from "$app/env/private"
import type { RequestEvent } from "./$types"

const reply = (value: object, status = 200): Response =>
	Response.json(value, { headers: { "Cache-Control": "no-store" }, status })

// The Orbiter authenticates both native protocols on loopback and forwards
// their original form bytes. No browser cookie or player ticket grants access.
export async function POST({
	request,
	params,
	url,
}: RequestEvent): Promise<Response> {
	if (!bearerMatches(request, ORBITER_KEY, "ORBITER_KEY"))
		return reply({ error: "Unauthorised" }, 403)
	const launch = request.headers.get("X-Mercury-Store-Launch")
	if (!launch || !/^[a-f0-9]{32}$/.test(launch))
		return reply({ error: "Invalid launch" }, 403)
	try {
		const query = storeFields(url.search)
		const place = query.get("placeId")
		if (
			!place ||
			!/^[1-9]\d{0,9}$/.test(place) ||
			Number(place) > 2147483647 ||
			query.getAll("placeId").length !== 1
		)
			return reply({ error: "Invalid place" }, 400)
		if (params.operation === "close") {
			await closeStore(Number(place), launch)
			return reply({})
		}
		const profile =
			params.operation === "profileLoad" ||
			params.operation === "profileSave"
		if (
			ratelimitKey(
				profile ? "playerProfile" : "dataStore",
				place,
				60,
				3000
			)
		)
			return reply({ error: "Request limit exceeded" }, 429)
		if (profile)
			return await playerProfile(
				Number(place),
				launch,
				request.headers.get("X-Mercury-Player-Ticket"),
				query,
				await readLimited(request, 262144),
				params.operation === "profileLoad"
			)
		const bytes = await readLimited(request, 1600000)
		const operation = parseStoreRequest(
			params.operation,
			query,
			storeFields(bytes)
		)
		const result = await executeStore(operation, launch)
		if ("error" in result) {
			if (result.error === "Inactive launch") return reply(result, 403)
			if (
				result.error === "Read budget exceeded" ||
				result.error === "Storage quota exceeded"
			)
				return reply(result, 429)
		}
		return reply(result)
	} catch (err) {
		if (err instanceof TooLargeError)
			return reply({ error: "Request too large" }, 413)
		if (
			err instanceof InvalidStoreRequestError ||
			err instanceof SyntaxError
		)
			return reply({ error: "Invalid DataStore request" }, 400)
		throw err
	}
}
