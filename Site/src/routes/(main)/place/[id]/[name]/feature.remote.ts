import { error, invalid } from "@sveltejs/kit"
import { type } from "arktype"
import { m } from "#lib/paraglide/messages.js"
import { authorise } from "#lib/server/auth.ts"
import { setPlaceFeatured } from "#lib/server/db/places.ts"
import { idTest } from "#lib/typeTests.ts"
import { form, getRequestEvent } from "$app/server"

const schema = type({
	action: type.enumerated("feature", "unfeature"),
	id: idTest,
})

export const featurePlaceForm = form(schema, async ({ action, id }, issues) => {
	const { user } = await authorise(getRequestEvent().locals, 5)
	const placeId = Number(id)
	if (!Number.isSafeInteger(placeId)) error(404, m.place_not_found())
	const changed = await setPlaceFeatured(
		placeId,
		action === "feature",
		user.id
	)
	if (!changed) invalid(issues(m.games_feature_stale()))
})
