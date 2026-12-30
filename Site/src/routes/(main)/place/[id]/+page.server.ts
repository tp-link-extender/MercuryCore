import { error, redirect } from "@sveltejs/kit"
import { Place as EconPlace } from "economy/types"
import { m } from "#lib/paraglide/messages.js"
import { assetRegex } from "#lib/paramTests.ts"
import { authorise } from "#lib/server/auth.ts"
import { placeSummaryOf } from "#lib/server/db/places.ts"
import { economyConnFailedMessage, ownsItem } from "#lib/server/economy.ts"
import { encode } from "#lib/urlName.ts"
import type { PageServerLoadEvent } from "./$types"

// these files r kinda like the no-man's land of the Mercury Core codebase

export async function load({ fetch: f, locals, params }: PageServerLoadEvent) {
	const { user } = await authorise(locals)
	if (!assetRegex.test(params.id)) error(404, m.place_not_found())
	const place = await placeSummaryOf(Number(params.id))

	if (place) {
		const owns = await ownsItem(
			f,
			user.id,
			new EconPlace(Number(params.id))
		)
		if (!owns.ok) error(500, economyConnFailedMessage())

		if (!place.privateServer || owns.value || user.permissionLevel >= 3)
			redirect(302, `/place/${params.id}/${encode(place.name)}`)
	}

	error(404, m.place_not_found())
}
