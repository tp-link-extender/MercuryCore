import { expect, test } from "bun:test"
import {
	notificationNotes,
	notificationOptions,
	notificationSelection,
	notificationText,
	notificationUrl,
	selectionLabel,
	tradeNotificationTypes,
} from "./notifications.ts"

test("notification actions preserve the view and page across redirects", () => {
	const options = { currentPage: 3, oldestFirst: true, unreadOnly: true }
	const action = notificationUrl(options, "markSelected")
	expect(action).toBe(
		"/notifications?/markSelected&view=unread&sort=oldest&p=3"
	)
	const parsed = notificationOptions(new URL(action, "https://example.org"))
	expect(notificationUrl(parsed)).toBe(
		"/notifications?view=unread&sort=oldest&p=3"
	)
	expect(notificationUrl({ oldestFirst: false, unreadOnly: false })).toBe(
		"/notifications"
	)
})

test("selection labels follow manual changes and group selection", () => {
	const read = { id: "a", read: true }
	const unread = { id: "b", read: false }
	const items = [read, unread, { id: "c", read: false }]
	expect(notificationSelection(items, "All")).toEqual(["a", "b", "c"])
	expect(notificationSelection(items, "None")).toEqual([])
	expect(notificationSelection(items, "Read")).toEqual(["a"])
	expect(notificationSelection(items, "Unread")).toEqual(["b", "c"])
	expect(selectionLabel(items, items)).toBe("All")
	expect(selectionLabel(items, [read, unread])).toBe("Select")
	expect(selectionLabel(items, [read])).toBe("Read")
	expect(selectionLabel(items, items.slice(1))).toBe("Unread")
	expect(selectionLabel(items, [unread])).toBe("Select")
	expect(selectionLabel(items, [])).toBe("Select")
})

test("comment replies share a display label", () => {
	expect(String(notificationNotes.CommentReply())).toBe(
		"Reply to your comment"
	)
	expect(notificationNotes.AssetCommentReply()).toBe(
		notificationNotes.CommentReply()
	)
})

test("notification sentences are built from their parts", () => {
	const username = "Al"
	const detail = "hi"
	expect(notificationText({ type: "Follower", username })).toBe(
		"Al is now following you!"
	)
	expect(notificationText({ detail, type: "ItemPurchase", username })).toBe(
		"Al just purchased your item hi"
	)
	expect(notificationText({ detail, type: "CommentReply", username })).toBe(
		"Al replied to your comment: hi"
	)
})

test("each trade action has a notification heading and names the acting user", () => {
	for (const [action, heading, sentence] of [
		["offer", "New trade offer", "Al sent you a trade offer."],
		["accept", "Trade accepted", "Al accepted your trade."],
		["decline", "Trade declined", "Al declined your trade."],
		["counter", "New counteroffer", "Al countered your trade."],
	] as const) {
		const type = tradeNotificationTypes[action]
		expect<string>(notificationNotes[type]()).toBe(heading)
		expect(notificationText({ type, username: "Al" })).toBe(sentence)
	}
})

test("hidden comments are never quoted, even by an older sentence", () => {
	const note = "Al commented on your asset: secret"
	for (const detail of ["secret", undefined])
		expect(
			notificationText({
				detail,
				hidden: true,
				note,
				type: "AssetComment",
				username: "Al",
			})
		).toBe("Al commented on your asset.")
})

test("the saved sentence is used when one can't be built", () => {
	for (const type of ["AssetComment", "Message"] as const)
		expect(notificationText({ note: "Old", type, username: "Al" })).toBe(
			"Old"
		)
})
