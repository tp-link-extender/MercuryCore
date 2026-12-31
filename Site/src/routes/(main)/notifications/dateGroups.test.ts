import { expect, test } from "bun:test"
import { m } from "#lib/paraglide/messages.js"
import { groupByDate } from "./dateGroups.ts"

const now = new Date("2026-06-15T12:00:00Z")
const at = (created: string) => ({ created: new Date(created) })

test("groups by UTC day, omitting empty groups", () => {
	const today = at("2026-06-15T00:00:00Z")
	const yesterday = at("2026-06-14T23:59:59Z")
	const older = at("2025-01-01T00:00:00Z")
	const groups = groupByDate([today, yesterday, older], now, false)
	expect(
		groups.map(({ notifications, title }) => [title, notifications])
	).toEqual([
		[m.account_today(), [today]],
		[m.account_yesterday(), [yesterday]],
		[m.account_long_ago(), [older]],
	])
})

test("puts the week and month boundaries in the newer group", () => {
	const week = at("2026-06-08T00:00:00Z")
	const month = at("2026-05-16T00:00:00Z")
	expect(
		groupByDate([week, month], now, false).map(({ title }) => title)
	).toEqual([m.account_last_week(), m.account_last_month()])
})
