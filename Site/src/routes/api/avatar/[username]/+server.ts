import { error } from "@sveltejs/kit"
import { authorise } from "#lib/server/auth.ts"
import { userIdOf } from "#lib/server/db/appearance.ts"
import { imageResponse } from "#lib/server/imageResponse.ts"
import { ratelimited, tooManyRequests } from "#lib/server/ratelimit.ts"
import { toRawId } from "#lib/server/recordId.ts"
import { waitForChange } from "#lib/server/waitForChange.ts"
import type { RequestEvent } from "./$types"

const timeout = 10 // seconds
// Rerenders are requested with a fresh ?r= query, so a changed avatar is never served stale from this cache
const avatarMaxAge = 300 // seconds

export async function GET({
	getClientAddress,
	locals,
	params,
	request,
	url,
}: RequestEvent) {
	// The moderation page shows the user's own avatar in its navbar, so moderated users can load avatars too
	await authorise(locals, undefined, true)

	let { username } = params
	if (!username) error(400, "Invalid Request")

	const wait = url.searchParams.has("wait")
	// Waiting holds a file watcher for up to 10 seconds, so a client can't ask for an unlimited number of them
	if (wait && ratelimited("avatarWait", getClientAddress, 60, 30))
		error(429, tooManyRequests)

	let shotType = "-head"
	if (username.endsWith("-body")) {
		username = username.slice(0, -"-body".length)
		shotType = "-body"
	}

	const userId = await userIdOf(username)
	if (!userId) error(404, "User not found")

	const path = `../data/avatars/${toRawId(userId)}${shotType}.png`

	try {
		if (wait)
			// If the file doesn't exist, this returns at once; if it does, wait for it to be modified, but not forever
			await waitForChange(path, timeout * 1000)

		// The file may still be missing after a wait, such as when it was never created, and reading it would fail
		if (!(await Bun.file(path).exists()))
			throw new Error("File does not exist")

		return imageResponse(request, Bun.file(path), {
			maxAge: avatarMaxAge,
		})
	} catch {
		// Revalidated on every use, so the avatar shows as soon as it has been rendered
		return imageResponse(request, Bun.file("static/dots.png"))
	}
}
