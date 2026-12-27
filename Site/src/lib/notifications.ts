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
	TradeAccepted: m.notification_trade_accepted,
	TradeCountered: m.notification_trade_countered,
	TradeDeclined: m.notification_trade_declined,
	TradeReceived: m.notification_trade_received,
})

export type NotificationType = keyof typeof notificationNotes

export const tradeNotificationTypes = Object.freeze({
	accept: "TradeAccepted",
	counter: "TradeCountered",
	decline: "TradeDeclined",
	offer: "TradeReceived",
} as const)

interface Sentence {
	detail?: string
	username: string
}

interface QuotingSentence {
	quoted(inputs: { username: string; detail: string }): string
	unquoted(inputs: { username: string }): string
}

const commentReply: QuotingSentence = {
	quoted: m.notification_text_comment_reply,
	unquoted: m.notification_text_comment_reply_hidden,
}

const commentSentences: { [_: string]: QuotingSentence } = Object.freeze({
	AssetComment: {
		quoted: m.notification_text_asset_comment,
		unquoted: m.notification_text_asset_comment_hidden,
	},
	AssetCommentReply: commentReply,
	CommentReply: commentReply,
	ForumPostReply: {
		quoted: m.notification_text_post_reply,
		unquoted: m.notification_text_post_reply_hidden,
	},
	ForumReplyReply: {
		quoted: m.notification_text_reply_reply,
		unquoted: m.notification_text_reply_reply_hidden,
	},
})

/**
 * Builds the sentence of a notification in the current locale.
 * @param hidden Whether the quoted comment has been deleted or moderated.
 * @param note The sentence saved by older versions of the Site, used if a translated one can't be built.
 */
export function notificationText({
	type,
	username,
	detail,
	hidden = false,
	note = "",
}: Sentence & {
	type: NotificationType
	hidden?: boolean
	note?: string
}): string {
	if (type === "Follower") return m.notification_text_follower({ username })
	if (type === "FriendRequest")
		return m.notification_text_friend_request({ username })
	if (type === "NewFriend")
		return m.notification_text_new_friend({ username })
	if (type === "TradeReceived")
		return m.notification_text_trade_received({ username })
	if (type === "TradeAccepted")
		return m.notification_text_trade_accepted({ username })
	if (type === "TradeDeclined")
		return m.notification_text_trade_declined({ username })
	if (type === "TradeCountered")
		return m.notification_text_trade_countered({ username })

	const comment = commentSentences[type]
	// The saved sentence quotes the comment too, so it must not be used for a hidden one
	if (comment && hidden) return comment.unquoted({ username })
	if (detail == null) return note
	if (comment) return comment.quoted({ detail, username })
	return type === "ItemPurchase"
		? m.notification_text_item_purchase({ detail, username })
		: note
}

export const notificationViews = Object.freeze([
	"all",
	"unread",
	"requests",
	"followers",
] as const)
export type NotificationView = (typeof notificationViews)[number]

interface ListOptions {
	currentPage?: number
	oldestFirst: boolean
	view: NotificationView
}

export const notificationOptions = (url: URL): ListOptions => ({
	currentPage: pageNumber(url.searchParams.get("p")),
	oldestFirst: url.searchParams.get("sort") === "oldest",
	view:
		notificationViews.find(v => v === url.searchParams.get("view")) ??
		"all",
})

export function notificationUrl(
	{ view, oldestFirst, currentPage = 1 }: ListOptions,
	action?: "markAll" | "markSelected" | "open"
): string {
	const search = new URLSearchParams()
	if (view !== "all") search.set("view", view)
	if (oldestFirst) search.set("sort", "oldest")
	if (currentPage > 1) search.set("p", String(currentPage))
	const query = [action && `/${action}`, search.toString()]
		.filter(Boolean)
		.join("&")
	return query ? `/notifications?${query}` : "/notifications"
}
