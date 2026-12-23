import { pageNumber } from "./pageNumber.ts"

export const notificationNotes = Object.freeze({
	AssetApproved: "Asset approval",
	AssetComment: "Comment on your asset",
	AssetCommentReply: "Reply to your comment",
	CommentReply: "Reply to your comment",
	Follower: "New follower",
	ForumMention: "Mention",
	ForumPost: "New forum post",
	ForumPostReply: "Reply to your post",
	ForumReplyReply: "Reply to your reply",
	FriendRequest: "Friend request",
	ItemPurchase: "Item purchased",
	Message: "New message",
	NewFriend: "New friend",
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
