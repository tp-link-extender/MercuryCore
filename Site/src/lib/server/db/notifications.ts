import { notificationPageSize } from "#lib/notificationPageSize.ts"
import {
	type NotificationType,
	type NotificationView,
	notificationText,
} from "#lib/notifications.ts"
import { dbQuery } from "#lib/server/db/query.ts"
import { Record, type RecordId } from "#lib/server/surreal.ts"
import countQuery from "./notifications/count.surql"
import listQuery from "./notifications/list.surql"
import { notificationListQuery } from "./notifications/listQuery.ts"
import notifyQuery from "./notifications/notify.surql"
import readQuery from "./notifications/read.surql"
import readAllQuery from "./notifications/readAll.surql"
import readSelectedQuery from "./notifications/readSelected.surql"
import unreadCountQuery from "./notifications/unreadCount.surql"

const toastQuery = `${unreadCountQuery}\n${notificationListQuery(listQuery, "unread", false)}`

export interface Notification {
	created: Date
	id: string
	// set by the route from the type, and read by the client
	link?: string
	// the translated sentence
	note: string
	read: boolean
	relativeId?: string
	sender: BasicUser
	type: NotificationType
}

interface NotificationRow extends Omit<Notification, "note"> {
	commentVisibility?: string
	detail?: string
	note?: string
}

const present = ({
	commentVisibility,
	detail,
	note,
	...notification
}: NotificationRow): Notification => ({
	...notification,
	note: notificationText({
		detail,
		// Comments from before the current comment system can't be found, so are still quoted
		hidden: commentVisibility != null && commentVisibility !== "Visible",
		note,
		type: notification.type,
		username: notification.sender.username,
	}),
})

export interface NotificationDestination {
	relativeId?: string
	sender: { username: string }
	type: NotificationType
}

export interface NotificationListOptions {
	oldestFirst: boolean
	page: number
	view: NotificationView
}

export async function notificationSummary(user: RecordId<"user">): Promise<{
	unreadNotificationCount: number
	notification: Notification | undefined
}> {
	const [unreadNotificationCount, [row]] = await dbQuery<
		[number, NotificationRow[]]
	>(toastQuery, { offset: 0, pageSize: 1, user })
	const notification = row && present(row)
	if (notification) delete notification.relativeId
	return { notification, unreadNotificationCount }
}

/** How many notifications a user has in total, and of the types which can be filtered to. */
export async function notificationCounts(
	user: RecordId<"user">
): Promise<{ all: number; followers: number; requests: number }> {
	const [rows] = await dbQuery<[{ type: NotificationType; count: number }[]]>(
		countQuery,
		{ user }
	)
	const of = (type: NotificationType): number =>
		rows.find(row => row.type === type)?.count ?? 0
	return {
		all: rows.reduce((total, row) => total + row.count, 0),
		followers: of("Follower"),
		requests: of("FriendRequest"),
	}
}

export async function notificationsOf(
	user: RecordId<"user">,
	{ view, page, oldestFirst }: NotificationListOptions
): Promise<Notification[]> {
	const query = notificationListQuery(listQuery, view, oldestFirst)
	const [rows] = await dbQuery<[NotificationRow[]]>(query, {
		offset: (page - 1) * notificationPageSize,
		pageSize: notificationPageSize,
		user,
	})
	return rows.map(present)
}

/**
 * Sends a notification from one user to another.
 * @param type The kind of notification, such as "Follower" or "AssetComment", which decides its link.
 * @param detail The quoted comment or item name.
 * @param relativeId The id of what the notification is about.
 */
export async function notify(
	sender: RecordId<"user">,
	receiver: RecordId<"user">,
	type: NotificationType,
	detail: string | undefined,
	relativeId: string
): Promise<void> {
	await dbQuery(notifyQuery, { detail, receiver, relativeId, sender, type })
}

/**
 * Marks one of a user's notifications as read.
 * @returns An empty array if the notification is missing or belongs to another user.
 */
export async function markNotificationRead(
	id: string,
	user: RecordId<"user">
): Promise<NotificationDestination[]> {
	const [rows] = await dbQuery<[NotificationDestination[]]>(readQuery, {
		notification: Record("notification", id),
		user,
	})
	return rows
}

export async function setSelectedNotificationsRead(
	ids: string[],
	user: RecordId<"user">,
	read: boolean
): Promise<void> {
	await dbQuery(readSelectedQuery, {
		notifications: ids.map(id => Record("notification", id)),
		read,
		user,
	})
}

export async function markAllNotificationsRead(
	user: RecordId<"user">
): Promise<void> {
	await dbQuery(readAllQuery, { user })
}
