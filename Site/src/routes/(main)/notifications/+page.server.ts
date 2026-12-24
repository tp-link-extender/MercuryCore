import { fail, redirect } from "@sveltejs/kit"
import { notificationPageSize } from "#lib/notificationPageSize.ts"
import { notificationOptions, notificationUrl } from "#lib/notifications.ts"
import { m } from "#lib/paraglide/messages.js"
import { authorise } from "#lib/server/auth.ts"
import {
	markAllNotificationsRead,
	markNotificationRead,
	notificationCount,
	setSelectedNotificationsRead,
} from "#lib/server/db/notifications.ts"
import pageQuery from "#lib/server/pageQuery.ts"
import { Record } from "#lib/server/surreal.ts"
import getNotifications, { notificationLink } from "../../notifications"
import type { Actions, PageServerLoadEvent } from "./$types"

const listUrl = (url: URL): string => notificationUrl(notificationOptions(url))

export async function load({ locals, parent, url }: PageServerLoadEvent) {
	const { user } = await authorise(locals)
	const { page, checkPages } = pageQuery(url)
	const { unreadOnly, oldestFirst } = notificationOptions(url)
	const resultCount = unreadOnly
		? (await parent()).unreadNotificationCount
		: await notificationCount(Record("user", user.id))
	const pages = Math.ceil(resultCount / notificationPageSize)
	checkPages(pages)

	return {
		currentPage: page,
		notificationItems: await getNotifications(user, {
			oldestFirst,
			page,
			unreadOnly,
		}),
		now: new Date(),
		oldestFirst,
		pages,
		resultCount,
		unreadOnly,
	}
}

export const actions = {
	markAll: async ({ locals, url }) => {
		const { user } = await authorise(locals)
		await markAllNotificationsRead(Record("user", user.id))
		redirect(303, listUrl(url))
	},
	markSelected: async ({ locals, request, url }) => {
		const { user } = await authorise(locals)
		const fields = await request.formData()
		const status = fields.get("status")
		if (status !== "read" && status !== "unread")
			return fail(400, {
				message: m.account_invalid_notification_status(),
			})
		const ids = fields
			.getAll("notification")
			.filter(
				(id): id is string => typeof id === "string" && id.length > 0
			)
			.slice(0, notificationPageSize)
		if (ids.length > 0)
			await setSelectedNotificationsRead(
				ids,
				Record("user", user.id),
				status === "read"
			)
		redirect(303, listUrl(url))
	},
	open: async ({ locals, request, url }) => {
		const { user } = await authorise(locals)
		const fields = await request.formData()
		const id = fields.get("notification")
		if (typeof id !== "string" || !id) redirect(303, listUrl(url))
		const [notification] = await markNotificationRead(
			id,
			Record("user", user.id)
		)
		redirect(
			303,
			(notification && notificationLink(notification)) || listUrl(url)
		)
	},
} satisfies Actions
