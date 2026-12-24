import { m } from "#lib/paraglide/messages.js"
import { pageNumber } from "./pageNumber.ts"

/** The heading of each type of notification. */
export const notificationNotes = Object.freeze({
	AssetApproved: m.notification_asset_approved,
	AssetComment: m.notification_asset_comment,
	AssetCommentReply: m.notification_asset_comment_reply,
	CommentReply: m.notification_asset_comment_reply,
	Follower: m.notification_follower,
	ForumMention: m.notification_forum_mention,
	ForumPost: m.notification_forum_post,
	ForumPostReply: m.notification_forum_post_reply,
	ForumReplyReply: m.notification_forum_reply_reply,
	FriendRequest: m.notification_friend_request,
	ItemPurchase: m.notification_item_purchase,
	Message: m.notification_message,
	NewFriend: m.notification_new_friend,
})

export type NotificationType = keyof typeof notificationNotes

interface ListOptions {
	currentPage?: number
	oldestFirst: boolean
	unreadOnly: boolean
}

export const notificationOptions = (url: URL): ListOptions => ({
	currentPage: pageNumber(url.searchParams.get("p")),
	oldestFirst: url.searchParams.get("sort") === "oldest",
	unreadOnly: url.searchParams.get("view") === "unread",
})

export function notificationUrl(
	{ unreadOnly, oldestFirst, currentPage = 1 }: ListOptions,
	action?: "markAll" | "markSelected" | "open"
): string {
	const search = new URLSearchParams()
	if (unreadOnly) search.set("view", "unread")
	if (oldestFirst) search.set("sort", "oldest")
	if (currentPage > 1) search.set("p", String(currentPage))
	const query = [action && `/${action}`, search.toString()]
		.filter(Boolean)
		.join("&")
	return query ? `/notifications?${query}` : "/notifications"
}

export const selectionOptions = Object.freeze([
	"All",
	"None",
	"Read",
	"Unread",
] as const)
export type SelectionOption = (typeof selectionOptions)[number]

interface Selectable {
	id: string
	read: boolean
}

export const notificationSelection = (
	items: Selectable[],
	option: SelectionOption
): string[] =>
	option === "None"
		? []
		: items
				.filter(
					item =>
						option === "All" || item.read === (option === "Read")
				)
				.map(item => item.id)

export function selectionLabel(
	items: Selectable[],
	selected: Selectable[]
): string {
	if (selected.length === 0) return "Select"
	if (selected.length === items.length) return "All"
	for (const option of ["Read", "Unread"] as const)
		if (
			selected.every(item => item.read === (option === "Read")) &&
			selected.length === notificationSelection(items, option).length
		)
			return option
	return "Select"
}
