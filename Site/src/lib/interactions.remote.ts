import { error, invalid } from "@sveltejs/kit"
import { type } from "arktype"
import { m } from "#lib/paraglide/messages.js"
import { authorise } from "#lib/server/auth.ts"
import { visibleAvatarOf } from "#lib/server/db/appearance.ts"
import {
	acceptFriendRequest,
	alreadyFriends,
	cancelRequest,
	declineRequest,
	follow,
	hasIncomingRequest,
	type Notice,
	type Pair,
	requestFriend,
	unfollow,
	unfriend,
	userRecordOf,
} from "#lib/server/db/social.ts"
import { ratelimitKey, ratelimitRemoteKey } from "#lib/server/ratelimit.ts"
import { toRawId } from "#lib/server/recordId.ts"
import requestRender from "#lib/server/requestRender.ts"
import { Record } from "#lib/server/surreal.ts"
import { command, form, getRequestEvent } from "$app/server"

// Friend and follow buttons are repeated per profile, so each is a `.for(username)` instance; the key arrives as `id`

const schema = type({
	id: "string",
})

async function getInteractData(username: string) {
	const { locals } = getRequestEvent()
	const { user } = await authorise(locals)

	const user2 = await userRecordOf(username, user.permissionLevel >= 3)
	if (!user2) error(404, m.lib_user_not_found())
	if (user.id === toRawId(user2)) error(400, m.lib_interact_self())

	const pair: Pair = { user: Record("user", user.id), user2 }
	return { pair, user }
}

const acceptNotice = (user: { id: string }): Notice => ({
	relativeId: user.id,
})

export const followForm = form(schema, async ({ id: username }, issues) => {
	const { user, pair } = await getInteractData(username)

	// Following, unfollowing and following again sends a new notification each time
	const limit = ratelimitRemoteKey(issues, "follow", user.id, 600, 30)
	if (limit) invalid(limit)

	await follow(pair, { relativeId: user.id })
})

export const unfollowForm = form(schema, async ({ id: username }) => {
	const { pair } = await getInteractData(username)
	await unfollow(pair)
})

export const unfriendForm = form(schema, async ({ id: username }) => {
	const { pair } = await getInteractData(username)
	await unfriend(pair)
})

export const requestForm = form(schema, async ({ id: username }, issues) => {
	const { user, pair } = await getInteractData(username)

	const limit = ratelimitRemoteKey(issues, "friendRequest", user.id, 600, 30)
	if (limit) invalid(limit)

	// Make sure users are not already friends
	if (await alreadyFriends(pair)) error(400, m.lib_already_friends())

	if (await hasIncomingRequest(pair)) {
		await acceptFriendRequest(pair, acceptNotice(user))
		return
	}

	await requestFriend(pair, { relativeId: user.id })
})

export const cancelForm = form(schema, async ({ id: username }) => {
	const { pair } = await getInteractData(username)
	await cancelRequest(pair)
})

export const declineForm = form(schema, async ({ id: username }) => {
	const { pair } = await getInteractData(username)
	await declineRequest(pair)
})

export const acceptForm = form(schema, async ({ id: username }) => {
	const { user, pair } = await getInteractData(username)

	// Make sure an incoming request exists before accepting
	if (!(await hasIncomingRequest(pair))) error(400, m.lib_no_friend_request())

	await acceptFriendRequest(pair, acceptNotice(user))
})

// A first model is generated on demand for PNG-only profiles.
export const prepareAvatar = command(schema, async ({ id: username }) => {
	const { fetch: f, locals } = getRequestEvent()
	const { user } = await authorise(locals)
	const lookup = () => visibleAvatarOf(username, user.permissionLevel >= 3)
	const avatar = await lookup()
	if (!avatar) error(404, m.lib_user_not_found())
	if (avatar.model && avatar.version)
		return { model: true, version: avatar.version }
	if (
		avatar.status === "Pending" ||
		avatar.status === "Rendering" ||
		ratelimitKey("previewViewer", user.id, 60, 6) ||
		ratelimitKey("previewAvatar", avatar.account, 60)
	)
		return
	try {
		await requestRender(f, "Avatar", avatar.account, avatar.username, true)
	} catch (err) {
		console.error(
			"Could not prepare the profile model",
			avatar.account,
			err
		)
		return
	}
	const next = await lookup()
	return next && { model: next.model, version: next.version }
})

export const rerenderForm = form(schema, async ({ id: username }) => {
	const { fetch: f, locals } = getRequestEvent()
	const { user } = await authorise(locals, 5)

	const user2 = await userRecordOf(username, user.permissionLevel >= 3)
	if (!user2) error(404, m.lib_user_not_found())

	try {
		await requestRender(f, "Avatar", toRawId(user2), username, true)
		const rendered = await visibleAvatarOf(
			username,
			user.permissionLevel >= 3
		)
		return {
			avatarBody: `/api/avatar/${username}-body?r=${Math.random()}`,
			modelVersion: rendered?.model ? rendered.version : undefined,
			version: rendered?.version,
		}
	} catch (err) {
		console.error(err)
		// Shown beside the button, so a failed render doesn't replace the profile with an error page
		invalid(m.lib_render_request_failed())
	}
})
