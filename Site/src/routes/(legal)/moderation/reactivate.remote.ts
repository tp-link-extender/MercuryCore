import { error, redirect } from "@sveltejs/kit"
import { m } from "#lib/paraglide/messages.js"
import { authorise } from "#lib/server/auth.ts"
import { unmoderate } from "#lib/server/db/moderation.ts"
import { ratelimited, tooManyRequestsMessage } from "#lib/server/ratelimit.ts"
import { form, getRequestEvent } from "$app/server"
import { getModeration } from "./getModeration.ts"

export const reactivateForm = form(async () => {
	const { locals, getClientAddress } = getRequestEvent()
	const { user } = await authorise(locals, undefined, true)

	if (ratelimited("reactivate", getClientAddress, 60, 10))
		error(429, tooManyRequestsMessage())

	const userModeration = await getModeration(user.id)
	if (new Date(userModeration.timeEnds).getTime() > Date.now())
		error(400, m.public_moderation_not_ended())
	if (userModeration.type === "Termination")
		error(400, m.public_moderation_cannot_reactivate())

	await unmoderate(user.id)

	redirect(302, "/home")
})
