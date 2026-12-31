import { m } from "#lib/paraglide/messages.js"

export interface DateGroup<T> {
	notifications: T[]
	start: number
	title: string
}

/** Groups notifications by how long ago they were created, newest group first and without empty groups. Days start at midnight in the local time zone, or in UTC. */
export function groupByDate<T extends { created: Date }>(
	items: T[],
	now: Date,
	local: boolean
): DateGroup<T>[] {
	const startOfDay = (daysAgo: number): number =>
		local
			? new Date(
					now.getFullYear(),
					now.getMonth(),
					now.getDate() - daysAgo
				).getTime()
			: Date.UTC(
					now.getUTCFullYear(),
					now.getUTCMonth(),
					now.getUTCDate() - daysAgo
				)
	const groups: DateGroup<T>[] = [
		{ notifications: [], start: startOfDay(0), title: m.account_today() },
		{
			notifications: [],
			start: startOfDay(1),
			title: m.account_yesterday(),
		},
		{
			notifications: [],
			start: startOfDay(7),
			title: m.account_last_week(),
		},
		{
			notifications: [],
			start: startOfDay(30),
			title: m.account_last_month(),
		},
	]
	const older: DateGroup<T> = {
		notifications: [],
		start: Number.NEGATIVE_INFINITY,
		title: m.account_long_ago(),
	}
	for (const item of items) {
		const group =
			groups.find(({ start }) => item.created.getTime() >= start) ?? older
		group.notifications.push(item)
	}
	return [...groups, older].filter(group => group.notifications.length > 0)
}
