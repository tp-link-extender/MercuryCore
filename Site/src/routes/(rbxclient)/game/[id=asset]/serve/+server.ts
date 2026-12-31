import { error } from "@sveltejs/kit"
import { bearerMatches } from "#lib/server/bearer.ts"
import config from "#lib/server/config.ts"
import { issueRuntimeTicket } from "#lib/server/db/places.ts"
import idToPort from "#lib/server/idToPort.ts"
import { luaId } from "#lib/server/loadscript.ts"
import { buildNamedLoadscript } from "#lib/server/loadscriptFile.ts"
import { SignScript } from "#lib/server/sign.ts"
import { ORBITER_KEY } from "$app/env/private"
import type { RequestEvent } from "./$types"

export async function GET({ params, request }: RequestEvent) {
	if (!bearerMatches(request, ORBITER_KEY, "ORBITER_KEY"))
		error(403, "Unauthorised")

	const id = Number(params.id)
	// Only the Orbiter's temporary Studio map name is accepted as a local asset.
	const studioMap = request.headers.get("X-Mercury-Studio-Map")
	const studioJob = request.headers.get("X-Mercury-Studio-Job")
	if (studioJob !== null && !/^[a-f0-9]{32}$/.test(studioJob))
		error(400, "Invalid Studio job")
	if (studioMap !== null && !/^studio-map-[0-9]{1,20}\.rbxl$/.test(studioMap))
		error(400, "Invalid Studio map name")

	// each server start gets a fresh ticket, so a captured one stops working once the server restarts
	const launch = request.headers.get("X-Mercury-Store-Launch")
	if (launch !== null && !/^[a-f0-9]{32}$/.test(launch))
		error(400, "Invalid launch")
	const serverTicket = await issueRuntimeTicket(id, launch)
	if (serverTicket === undefined) error(404, "Place not found")

	// TODO: move to url without param
	const serverPresenceUrl = `https://${config.Domain}/game/serverpresence?ticket=${serverTicket}`

	const script = await buildNamedLoadscript(
		"host",
		{
			BASE_URL: config.Domain,
			MAP_LOCATION: studioMap
				? `rbxasset://${studioMap}`
				: `https://${config.Domain}/game/${id}?serverTicket=${encodeURIComponent(serverTicket)}`,
			PERSISTENCE_URL: studioJob
				? `http://127.0.0.1:64990/studio/${studioJob}/`
				: "",
			PLACE_ID: luaId(id),
			SERVER_PORT: idToPort(id),
			SERVER_PRESENCE_URL: serverPresenceUrl,
			SERVER_TICKET: serverTicket,
		},
		{ place: id, ticket: serverTicket }
	)

	return new Response(await SignScript(script), {
		headers: {
			"Cache-Control": "no-store",
		},
	})
}
