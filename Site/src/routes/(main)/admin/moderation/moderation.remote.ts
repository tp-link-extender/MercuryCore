import { invalid } from "@sveltejs/kit"
import { type } from "arktype"
import { closeTrades } from "economy/api"
import { User } from "economy/types"
import { formatDate } from "#lib/i18n.ts"
import { m } from "#lib/paraglide/messages.js"
import { authorise } from "#lib/server/auth.ts"
import { moderate, moderateeOf, unban } from "#lib/server/db/moderation.ts"
import { findWhere } from "#lib/server/db/records.ts"
import { sendModerationDiscordWebhook } from "#lib/server/discordModerationWebhook.ts"
import { ratelimitRemote } from "#lib/server/ratelimit.ts"
import { Record } from "#lib/server/surreal.ts"
import type { ClientForm } from "#lib/validate.ts"
import { form, getRequestEvent } from "$app/server"
import moderationOptions from "./moderationOptions"

const schema = type({
	// enum to allow 1 to be selected initially
	action: type.enumerated(...moderationOptions).configure({
		problem: "must be a valid moderation action",
	}),
	"banDate?": type("string | undefined").pipe.try(date => {
		if (!date) return undefined
		const d = new Date(date)
		if (Number.isNaN(d.getTime())) throw new TypeError("Invalid date")
		return d
	}),
	reason: "15 <= string <= 150",
	username: "3 <= string <= 21",
})

// Rejections are thrown with invalid rather than returned, so the form keeps the values that were submitted. A returned issue counts as a success to the client, which resets the form
export const formData: ClientForm<typeof schema.inferIn> = form(
	schema,
	async ({ username, action, banDate, reason }, issues) => {
		const { locals, getClientAddress, fetch: f } = getRequestEvent()
		const { user } = await authorise(locals, 4)

		// Rejections are logged with their reason: they write nothing and throw nothing, so without a line here a refused moderation is indistinguishable from a lost request in the server logs
		if (action === "Ban" && (banDate?.getTime() || 0) < Date.now()) {
			console.log(`Moderation of ${username} rejected: invalid ban date`)
			invalid(issues.banDate(m.admin_invalid_date()))
		}

		const getModeratee = await moderateeOf(username)
		if (!getModeratee) {
			console.log(
				`Moderation of ${username} rejected: user does not exist`
			)
			invalid(issues.username(m.admin_user_does_not_exist()))
		}
		if (getModeratee.permissionLevel > 2) {
			console.log(`Moderation of ${username} rejected: staff target`)
			invalid(issues.username(m.admin_moderate_staff()))
		}
		if (getModeratee.id === user.id) {
			console.log(`Moderation of ${username} rejected: self-moderation`)
			invalid(issues.username(m.admin_moderate_self()))
		}

		const limit = ratelimitRemote(
			issues,
			"moderateUser",
			getClientAddress,
			30
		)
		if (limit) invalid(limit)

		const qParams = Object.freeze({
			moderatee: Record("user", getModeratee.id),
			user: Record("user", user.id),
		})

		const moderated = await findWhere(
			"moderation",
			"out = $moderatee AND active = true",
			qParams
		)

		if (action === "Unban") {
			if (!moderated) {
				console.log(`Moderation of ${username} rejected: not moderated`)
				invalid(issues.action(m.admin_unban_not_moderated()))
			}

			await unban({
				...qParams,
				note: `Unban ${username}: ${reason}`,
			})

			console.log(`${username} unbanned by ${user.username}`)

			return { success: m.admin_unbanned({ username }) }
		}

		if (moderated) {
			console.log(`Moderation of ${username} rejected: already moderated`)
			invalid(issues.username(m.admin_already_moderated()))
		}

		const actionLabels: { [_: string]: () => [string, string] } = {
			Ban: () => [
				`Ban ${username}`,
				`banned until ${banDate ? formatDate(banDate) : undefined}`,
			],
			Termination: () => [`Terminate ${username}`, "terminated"],
			Warning: () => [`Warn ${username}`, "warned"],
		}

		const [note, actioned] = actionLabels[action]()

		await moderate({
			...qParams,
			moderationAction: action,
			note: `${note}: ${reason}`,
			reason,
			// The date field is sent with every action when JavaScript is off, though only a ban has an end
			timeEnds: action === "Ban" && banDate ? banDate : new Date(),
		})

		// A moderation must still take effect if Economy is down. The next trade read retries the closure.
		if (
			(action === "Ban" || action === "Termination") &&
			!(await closeTrades(f, new User(getModeratee.id)))
		)
			console.error(
				"Failed to close trades after moderation",
				getModeratee.id
			)

		await sendModerationDiscordWebhook({
			action,
			moderatorUsername: user.username,
			reason,
			username,
		})

		console.log(`${username} ${actioned} by ${user.username}`)

		const successMessages: { [_: string]: () => string } = {
			Ban: () =>
				m.admin_banned({
					date: banDate ? formatDate(banDate) : "",
					username,
				}),
			Termination: () => m.admin_terminated({ username }),
			Warning: () => m.admin_warned({ username }),
		}

		return { success: successMessages[action]() }
	}
)
