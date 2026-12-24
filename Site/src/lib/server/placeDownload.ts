import { error, type RequestEvent } from "@sveltejs/kit"
import { Place } from "economy/types"
import { m } from "#lib/paraglide/messages.js"
import { bearerMatches } from "#lib/server/bearer.ts"
import constantTimeEqual from "#lib/server/constantTimeEqual.ts"
import { placeAccess } from "#lib/server/db/places.ts"
import { renderDownloadHash } from "#lib/server/db/renders.ts"
import { economyConnFailedMessage, ownsItem } from "#lib/server/economy.ts"
import { hashToken } from "#lib/server/token.ts"
import { ORBITER_KEY } from "$app/env/private"

/** Checks whether a request may download the raw place file. */
export async function authorisePlaceDownload(
	id: number,
	{
		fetch: f,
		locals,
		request,
		url,
	}: Pick<RequestEvent, "fetch" | "locals" | "request" | "url">
): Promise<void> {
	const place = await placeAccess(id)
	if (!place) error(404, m.server_not_found())

	const ticket = url.searchParams.get("serverTicket")
	if (
		bearerMatches(request, ORBITER_KEY, "ORBITER_KEY") ||
		constantTimeEqual(ticket, place.runtimeTicket)
	)
		return

	const render = url.searchParams.get("render")
	const downloadTicket = url.searchParams.get("downloadTicket")
	if (
		render &&
		downloadTicket &&
		constantTimeEqual(
			hashToken(downloadTicket),
			await renderDownloadHash(render, id)
		)
	)
		return

	if (!locals.user) error(403, m.server_unauthorised())
	if (locals.user.permissionLevel >= 5) return

	const owns = await ownsItem(f, locals.user.id, new Place(id))
	if (!owns.ok) error(500, economyConnFailedMessage())
	if (!owns.value) error(403, m.server_unauthorised())
}
