import { error } from "@sveltejs/kit"
import { authorise } from "#lib/server/auth.ts"
import { avatarOf } from "#lib/server/db/appearance.ts"
import { imageResponse } from "#lib/server/imageResponse.ts"
import { avatarPath } from "#lib/server/images.ts"
import { ratelimited, tooManyRequests } from "#lib/server/ratelimit.ts"
import { renderFileMatcher } from "#lib/server/renderFileMatch.ts"
import { waitForChange } from "#lib/server/waitForChange.ts"
import { waitForRender } from "#lib/server/waitForRender.ts"
import type { RequestEvent } from "./$types"

const timeout = 10 // seconds
// Share the wait across headshots that were requested during the same render.
const pending = new Map<string, Promise<void>>()

function waitForHeadshot(id: string): Promise<void> {
	const existing = pending.get(id)
	if (existing) return existing
	const task = waitForRender(id)
		.catch(() => undefined)
		.finally(() => pending.delete(id))
	pending.set(id, task)
	return task
}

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

	let avatar = await avatarOf(username)
	if (!avatar) error(404, "User not found")

	try {
		if (shotType === "-head" && avatar.pending) {
			await waitForHeadshot(avatar.pending)
			avatar = (await avatarOf(username)) ?? avatar
		} else if (wait) {
			const matches = renderFileMatcher("Avatar", avatar.account)
			const changed = await waitForChange(
				"../data/avatars",
				timeout * 1000,
				name => matches(name) && !!name?.endsWith(`${shotType}.png`)
			)
			// The files are written before the version is published. Ignore stale task writes.
			if (changed)
				for (const delay of [0, 40, 100, 200, 400]) {
					if (delay) await Bun.sleep(delay)
					const next = await avatarOf(username)
					if (next && next.version !== avatar.version) {
						avatar = next
						break
					}
				}
		}
		const path = `${avatarPath(avatar.account, avatar.version)}${shotType}.png`

		// The file may still be missing after a wait, such as when it was never created, and reading it would fail
		if (!(await Bun.file(path).exists()))
			throw new Error("File does not exist")

		return imageResponse(request, Bun.file(path), {
			maxAge: shotType === "-body" ? 300 : undefined,
		})
	} catch {
		// Revalidated on every use, so the avatar shows as soon as it has been rendered
		return imageResponse(request, Bun.file("static/dots.png"))
	}
}
