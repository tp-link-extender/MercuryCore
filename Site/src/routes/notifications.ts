import {
	type NotificationDestination,
	type NotificationListOptions,
	notificationsOf,
} from "#lib/server/db/notifications.ts"
import { Record } from "#lib/server/surreal.ts"

export function notificationLink(
	notification: NotificationDestination
): string | undefined {
	switch (notification.type) {
		case "AssetApproved":
		case "ForumMention":
		case "ForumPost":
		case "ForumPostReply":
		case "ForumReplyReply":
		case "Message":
			return undefined
		case "Follower":
		case "FriendRequest":
		case "NewFriend":
			return `/user/${notification.sender.username}`
		case "TradeReceived":
		case "TradeAccepted":
		case "TradeDeclined":
		case "TradeCountered":
			if (notification.relativeId)
				return `/trades?trade=${encodeURIComponent(notification.relativeId)}`
			if (notification.type === "TradeAccepted")
				return "/trades?tab=completed"
			if (notification.type === "TradeDeclined")
				return "/trades?tab=closed"
			return "/trades"
		case "AssetComment":
		case "AssetCommentReply":
		case "CommentReply":
			return notification.relativeId
				? `/comment/${notification.relativeId}`
				: undefined
		case "ItemPurchase":
			return notification.relativeId
				? `/catalog/${notification.relativeId}`
				: undefined
	}
}

export default async function getNotifications(
	user: SessionUser,
	options: NotificationListOptions
) {
	const notifications = await notificationsOf(
		Record("user", user.id),
		options
	)
	for (const notification of notifications) {
		notification.link = notificationLink(notification)
		delete notification.relativeId
	}
	return notifications
}
