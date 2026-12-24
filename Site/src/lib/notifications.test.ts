import { expect, test } from "bun:test"
import {
	notificationNotes,
	notificationOptions,
	notificationSelection,
	notificationUrl,
	selectionLabel,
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
