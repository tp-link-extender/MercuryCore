// Keep the predicates explicit so SurrealDB can use the recipient and read-state indices.
export function notificationListQuery(
	template: string,
	unreadOnly: boolean,
	oldestFirst: boolean
): string {
	if (!template.includes("{{filter}}") || !template.includes("{{direction}}"))
		throw new Error("Missing notification query placeholder")

	return template
		.replace("{{filter}}", unreadOnly ? "AND read = false" : "")
		.replaceAll("{{direction}}", oldestFirst ? "ASC" : "DESC")
}
