import type { NotificationView } from "#lib/notifications.ts"

const filters: { [_ in NotificationView]: string } = Object.freeze({
	all: "",
	followers: 'AND type = "Follower"',
	requests: 'AND type = "FriendRequest"',
	unread: "AND read = false",
})

// Keep the predicates explicit so SurrealDB can use the recipient and read-state indices.
export function notificationListQuery(
	template: string,
	view: NotificationView,
	oldestFirst: boolean
): string {
	if (!template.includes("{{filter}}") || !template.includes("{{direction}}"))
		throw new Error("Missing notification query placeholder")

	return template
		.replace("{{filter}}", filters[view])
		.replaceAll("{{direction}}", oldestFirst ? "ASC" : "DESC")
}
