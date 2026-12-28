import { expect, test } from "bun:test"
import {
	defaults,
	mobileOrder,
	move,
	parseLayout,
	resetOrder,
	sections,
} from "./profileLayout.ts"

test("sections only join the Avatar column on explicit side drops", () => {
	const base = defaults()
	const above = move(base, "badges", { index: 2, lane: "rows" })
	expect(above.rows.slice(2, 4)).toEqual(["badges", "avatar"])
	expect(above.beside).toEqual(["about"])
	const paired = move(above, "friends", {
		avatar: "right",
		index: 0,
		lane: "beside",
	})
	expect(paired.beside).toEqual(["friends", "about"])
	const sorted = move(paired, "about", { index: 0, lane: "beside" })
	expect(sorted.beside).toEqual(["about", "friends"])
	expect(sorted.avatar).toBe("right")
	expect(sorted.rows).toEqual(paired.rows)
	expect(parseLayout(JSON.stringify(sorted))).toEqual(sorted)
})

test("mobile follows desktop until reordered, leaving desktop and visibility intact", () => {
	const base = defaults()
	base.hidden = ["groups"]
	expect(mobileOrder(base)).toEqual([...sections])
	const next = move(base, "inventory", { index: 0, lane: "mobile" })
	expect(next).toEqual({
		...base,
		mobile: ["inventory", ...sections.slice(0, -1)],
	})
	expect(
		mobileOrder(move(next, "friends", { index: 1, lane: "beside" }))
	).toEqual(mobileOrder(next))
})

test("reset only changes the current device order and preserves hidden sections", () => {
	const base = defaults()
	base.hidden = ["groups"]
	expect(resetOrder(base, false)).toBe(base)
	expect(resetOrder(base, true)).toBe(base)
	const desktop = move(base, "badges", { index: 0, lane: "beside" })
	const both = move(desktop, "inventory", { index: 0, lane: "mobile" })
	expect(resetOrder(both, false)).toEqual({ ...base, mobile: both.mobile })
	expect(resetOrder(both, true)).toEqual(desktop)
	expect(mobileOrder(resetOrder(both, true))).toEqual(mobileOrder(desktop))
})

test("saved layouts cannot drop, duplicate, or hide required content", () => {
	const base = defaults()
	for (const change of [
		{ hidden: ["about"] },
		{ hidden: ["avatar"] },
		{ hidden: ["other"] },
		{ beside: ["badges", "badges"] },
		{ mobile: ["avatar"] },
		{ rows: [] },
		{
			beside: ["creations", "badges"],
			rows: ["avatar", "friends", "groups", "about", "inventory"],
		},
	])
		expect(
			parseLayout(JSON.stringify({ ...base, ...change }))
		).toBeUndefined()
	expect(parseLayout("null")).toBeUndefined()
	expect(parseLayout("")).toBeUndefined()
})
