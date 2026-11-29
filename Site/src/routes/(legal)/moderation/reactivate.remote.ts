import { error, redirect } from "@sveltejs/kit"
import { authorise } from "#lib/server/auth.ts"
import { activeModerationOf, unmoderate } from "#lib/server/db/moderation.ts"
import { ratelimited, tooManyRequests } from "#lib/server/ratelimit.ts"
import { form, getRequestEvent } from "$app/server"

async function getModeration(id: string) {
	const moderation = await activeModerationOf(id)
	if (!moderation) redirect(302, "/home")

	return moderation
}

export const reactivateForm = form(async () => {
	const { locals, getClientAddress } = getRequestEvent()
	const { user } = await authorise(locals, undefined, true)

	if (ratelimited("reactivate", getClientAddress, 60, 10))
		error(429, tooManyRequests)

	const userModeration = await getModeration(user.id)
	if (new Date(userModeration.timeEnds).getTime() > Date.now())
		error(400, "Your moderation action has not yet ended")
	if (userModeration.type === "Termination")
		error(400, "You cannot reactivate your account")

	await unmoderate(user.id)

	redirect(302, "/home")
})
