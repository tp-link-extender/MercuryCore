import { error, redirect } from "@sveltejs/kit"
import { Place as EconPlace } from "economy/types"
import { launcherPlatform } from "#lib/launcher.ts"
import { m } from "#lib/paraglide/messages.js"
import { assetRegex } from "#lib/paramTests.ts"
import { authorise } from "#lib/server/auth.ts"
import config from "#lib/server/config.ts"
import { placePageOf } from "#lib/server/db/places.ts"
import { economyConnFailedMessage, itemOwner } from "#lib/server/economy.ts"
import { Record } from "#lib/server/surreal.ts"
import { couldMatch, encode } from "#lib/urlName.ts"
import type { PageServerLoadEvent } from "./$types"
import { ticketMatches } from "./findPlace.ts"

const thumbnails = config.Images.DefaultPlaceThumbnails

export async function load({
	fetch: f,
	locals,
	params,
	request,
	url,
}: PageServerLoadEvent) {
	if (!assetRegex.test(params.id)) error(404, m.place_not_found())
	const { user } = await authorise(locals)
	const privateTicket = url.searchParams.get("privateServer")
	const id = Number(params.id)
	const found = await placePageOf(id, Record("user", user.id))
	if (!found) error(404, m.place_not_found())

	const owner = await itemOwner(f, new EconPlace(id))
	if (!owner.ok) error(500, economyConnFailedMessage())
	const place = {
		...found,
		ownerUser: owner.value?.banned ? null : owner.value,
	}

	const isOwner = owner.value?.id === user.id
	const hasTicket = ticketMatches(privateTicket, place)
	if (!isOwner && place.privateServer && !hasTicket)
		error(404, m.place_not_found())

	// Non-owners only get back the ticket they came with, so seeing a place while it's public doesn't give access once it's private
	if (!isOwner)
		place.privateTicket =
			place.privateServer && hasTicket ? place.privateTicket : ""

	// ahh, reminds me of early Mercury 2
	const slug = encode(place.name)
	if (!couldMatch(place.name, params.name))
		// Invitation links made before a rename still need their ticket
		redirect(302, `/place/${id}/${slug}${url.search}`)

	// don't check gameserver status here or your mercury will slow to a crawl

	return {
		clientVersion: place.clientVersion,
		launcher: launcherPlatform(request.headers.get("user-agent")),
		orbiterURL: config.Orbiter.PublicURL,
		place,
		scheme: config.LauncherURI,
		slug,
		thumbnails: [id % thumbnails.length],
	}
}
