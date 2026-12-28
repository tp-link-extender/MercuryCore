import { expect, test } from "bun:test"
import { type Geometry, target } from "./drag.ts"
import {
	canPair,
	defaults,
	desktopLayout,
	desktopRows,
	type Layout,
	mobileOrder,
	move,
	parseLayout,
	type Row,
	resetOrder,
	rowOf,
	type Section,
	sections,
	setFeaturedGame,
	sideOf,
	single,
	usesColumns,
} from "./profileLayout.ts"

const restore = (layout: Layout): Layout | undefined =>
	parseLayout(JSON.stringify(layout))

test("existing profiles keep their Avatar side and stack", () => {
	const legacy = {
		avatar: "left",
		beside: ["about", "badges"],
		hidden: [],
		mobile: null,
		rows: ["creations", "friends", "avatar", "groups", "inventory"],
	}
	expect(parseLayout(JSON.stringify(legacy))?.rows[2]).toEqual([
		["avatar"],
		["about", "badges"],
	])
	expect(
		parseLayout(JSON.stringify({ ...legacy, avatar: "right" }))?.rows[2]
	).toEqual([["about", "badges"], ["avatar"]])
	for (const change of [
		{ avatar: "top" },
		{ beside: ["badges", "badges"] },
		{
			beside: ["creations", "badges"],
			rows: ["avatar", "friends", "groups", "about", "inventory"],
		},
	])
		expect(
			parseLayout(JSON.stringify({ ...legacy, ...change }))
		).toBeUndefined()
})

test("default and reset layouts put About directly below Avatar", () => {
	const base = defaults()
	expect(base.rows[2]).toEqual([["avatar", "about"], ["badges"]])
	const custom = move(base, "about", {
		index: 0,
		kind: "stack",
		row: 2,
		side: 1,
	})
	expect(resetOrder(custom, false)).toEqual(base)
	expect(mobileOrder(base)).toEqual([...sections])
})

test("Badges, Friends and Groups fill the row until paired and expand again when separated", () => {
	const base = defaults()
	for (const key of ["badges", "friends", "groups"] as const) {
		expect(usesColumns(single(key, 1))).toBe(false)
		const solo = move(base, key, { index: 0, kind: "row" })
		expect(usesColumns(solo.rows[0])).toBe(false)
		expect(move(solo, key, { kind: "align", side: 1 })).toBe(solo)
		const paired = move(solo, key, { kind: "pair", peer: "about", side: 1 })
		expect(usesColumns(paired.rows[rowOf(paired.rows, key)])).toBe(true)
		const separated = move(paired, "about", { index: 0, kind: "row" })
		expect(usesColumns(separated.rows[rowOf(separated.rows, key)])).toBe(
			false
		)
		expect(restore(separated)).toEqual(separated)
	}
})

test("dropping a tall component above a paired list frees the list on either side", () => {
	const base = move(setFeaturedGame(defaults(), 123456789), "about", {
		index: 0,
		kind: "row",
	})
	for (const key of ["friends", "badges", "groups"] as const)
		for (const tall of ["avatar", "featuredGame"] as const)
			for (const side of [0, 1] as const) {
				const paired = move(base, key, {
					kind: "pair",
					peer: "about",
					side,
				})
				const stacked = move(paired, tall, {
					index: 0,
					kind: "stack",
					row: rowOf(paired.rows, key),
					side,
				})
				const rows = desktopRows(stacked.rows, {
					about: 110,
					[tall]: 444,
				})
				const i = rowOf(rows, key)
				expect(rows[i - 1][side]).toEqual([tall])
				expect(rows[i - 1][1 - side]).toEqual(["about"])
				expect(rows[i]).toEqual(single(key))
				expect(restore({ ...stacked, rows })?.rows).toEqual(rows)
			}
})

test("mobile inherits the displayed rows after saving and subsequent desktop moves", () => {
	const paired = move(defaults(), "friends", {
		kind: "pair",
		peer: "about",
		side: 0,
	})
	const stacked = move(paired, "avatar", {
		index: 0,
		kind: "stack",
		row: rowOf(paired.rows, "friends"),
		side: 0,
	})
	const heights = { about: 103, avatar: 444, friends: 186 }
	const displayed = desktopLayout(stacked, heights)
	const saved = restore(displayed)
	if (!saved) throw new Error("Expected a valid saved profile")
	const order: Section[] = [
		"creations",
		"badges",
		"avatar",
		"about",
		"friends",
		"groups",
		"inventory",
	]
	expect(mobileOrder(saved)).toEqual(order)
	expect(saved.mobile).toBeNull()
	expect(desktopLayout(saved, heights)).toBe(saved)
	const moved = move(saved, "inventory", { index: 0, kind: "shift" })
	expect(mobileOrder(moved)).toEqual(["inventory", ...order.slice(0, -1)])
	const custom = move(stacked, "inventory", { index: 0, kind: "mobile" })
	expect(desktopLayout(custom, heights).mobile).toEqual(custom.mobile)
})

test("lists stay beside overlapping content until the opposite stack ends", () => {
	const rows: Row[] = [[["avatar"], ["about", "friends", "groups"]]]
	expect(desktopRows(rows, { about: 110 })).toEqual(rows)
	const heights = { about: 110, avatar: 444, friends: 180 }
	expect(desktopRows(rows, heights)).toEqual(rows)
	expect(desktopRows(rows, { ...heights, avatar: 325 })).toEqual([
		[["avatar"], ["about", "friends"]],
		single("groups"),
	])
	expect(desktopRows([[[], ["friends", "groups", "about"]]], {})).toEqual([
		single("friends"),
		single("groups"),
		single("about", 1),
	])
})

test("Avatar, About and Featured Game retain their half width and side after reordering", () => {
	const base = setFeaturedGame(defaults(), 123456789)
	for (const key of ["avatar", "about", "featuredGame"] as const) {
		const solo = move(base, key, { index: 0, kind: "row" })
		expect(usesColumns(solo.rows[0])).toBe(true)
		const right = move(solo, key, { kind: "align", side: 1 })
		expect(right.rows[0]).toEqual(single(key, 1))
		const lower = move(right, key, {
			index: right.rows.length,
			kind: "row",
		})
		expect(lower.rows.at(-1)).toEqual(single(key, 1))
		expect(restore(lower)).toEqual(lower)
		const left = move(lower, key, { kind: "align", side: 0 })
		expect(left.rows.at(-1)).toEqual(single(key))
		expect(mobileOrder(left)).toEqual(mobileOrder(lower))
	}
})

test("a row drop detaches, a column drop stacks, and a vertical move stays in the stack", () => {
	const base = defaults()
	const above = move(base, "badges", { index: 2, kind: "row" })
	expect(above.rows.slice(2, 4)).toEqual([
		single("badges"),
		[["avatar", "about"], []],
	])
	const separated = move(above, "about", { kind: "align", side: 1 })
	expect(separated.rows[3]).toEqual([["avatar"], ["about"]])
	const paired = move(separated, "friends", {
		index: 0,
		kind: "stack",
		row: 3,
		side: 1,
	})
	expect(paired.rows[2]).toEqual([["avatar"], ["friends", "about"]])
	const sorted = move(paired, "about", {
		index: 0,
		kind: "stack",
		row: 2,
		side: 1,
	})
	expect(sorted.rows[2]).toEqual([["avatar"], ["about", "friends"]])
	expect(restore(sorted)).toEqual(sorted)
	expect(base).toEqual(defaults())
})

test("aligning a stacked component independently keeps its neighbours in place", () => {
	const base = defaults()
	const right = move(base, "about", { kind: "align", side: 1 })
	expect(right.rows[2]).toEqual([["avatar"], ["badges", "about"]])
	expect(move(right, "about", { kind: "align", side: 0 })).toEqual(base)
	expect(move(base, "avatar", { kind: "align", side: 1 }).rows[2]).toEqual([
		["about"],
		["avatar", "badges"],
	])
	expect(move(base, "badges", { kind: "align", side: 0 }).rows[2]).toEqual([
		["badges", "about"],
		["avatar"],
	])
	expect(base).toEqual(defaults())
})

test("dragging across a stack respects the drop height and moves only the selected sections", () => {
	const bounds: Geometry = {
		width: 1000,
		zones: [
			{
				bottom: 571,
				columns: [
					[
						{
							bottom: 444,
							key: "avatar",
							left: 0,
							top: 0,
							width: 488,
						},
						{
							bottom: 571,
							key: "about",
							left: 0,
							top: 468,
							width: 488,
						},
					],
					[
						{
							bottom: 204,
							key: "badges",
							left: 512,
							top: 0,
							width: 488,
						},
					],
				],
				top: 0,
			},
		],
	}
	const base = move(defaults(), "avatar", { index: 0, kind: "shift" })
	const drop = (key: "about" | "badges", x: number, y: number): Row => {
		const to = target(
			bounds,
			false,
			key,
			x,
			y,
			key === "about" ? 600 : -400
		)
		if (!to) throw new Error("Expected a drop target")
		const moved = move(base, key, to)
		expect(restore(moved)).toEqual(moved)
		return moved.rows[0]
	}
	expect(drop("about", 750, 50)).toEqual([["avatar"], ["about", "badges"]])
	expect(drop("about", 750, 490)).toEqual([["avatar"], ["badges", "about"]])
	expect(drop("badges", 150, 490)).toEqual([["avatar", "badges"], ["about"]])
})

test("all six half-width components can pair in either direction and swap", () => {
	const base = setFeaturedGame(defaults(), 123456789)
	base.rows = mobileOrder(base).map(key => single(key))
	const keys = mobileOrder(base).filter(canPair)
	expect(keys).toHaveLength(6)
	for (const key of keys)
		for (const peer of keys) {
			if (peer === key) continue
			for (const side of [0, 1] as const) {
				const paired = move(base, key, { kind: "pair", peer, side })
				const i = rowOf(paired.rows, key)
				expect(paired.rows[i][side]).toContain(key)
				expect(paired.rows[i][1 - side]).toContain(peer)
				const swapped = move(paired, key, {
					kind: "align",
					side: side ? 0 : 1,
				})
				expect(sideOf(swapped.rows[i], peer)).toBe(side)
				expect(restore(swapped)).toEqual(swapped)
			}
		}
	for (const key of ["inventory", "creations"] as const) {
		expect(move(base, key, { kind: "pair", peer: "avatar", side: 0 })).toBe(
			base
		)
		expect(move(base, "badges", { kind: "pair", peer: key, side: 0 })).toBe(
			base
		)
	}
})

test("changing partners across filled pairs keeps both rows occupied", () => {
	const base = setFeaturedGame(defaults(), 123456789)
	const a = move(base, "about", { kind: "pair", peer: "badges", side: 0 })
	const b = move(a, "featuredGame", { kind: "pair", peer: "avatar", side: 0 })
	const next = move(b, "badges", { kind: "pair", peer: "avatar", side: 1 })
	expect(next.rows).toContainEqual([["avatar"], ["badges"]])
	expect(next.rows).toContainEqual([["about"], ["featuredGame"]])
	expect(restore(next)).toEqual(next)
})

test("mobile follows desktop until reordered and each reset preserves visibility and the other order", () => {
	const base = defaults()
	base.hidden = ["groups"]
	expect(mobileOrder(base)).toEqual([...sections])
	expect(resetOrder(base, false)).toBe(base)
	expect(resetOrder(base, true)).toBe(base)
	expect(move(base, "friends", { index: 1, kind: "mobile" })).toBe(base)
	const desktop = move(base, "badges", {
		kind: "pair",
		peer: "about",
		side: 0,
	})
	const both = move(desktop, "inventory", { index: 0, kind: "mobile" })
	expect(both.rows).toEqual(desktop.rows)
	expect(both.mobile?.[0]).toBe("inventory")
	expect(resetOrder(both, false)).toEqual({ ...base, mobile: both.mobile })
	expect(resetOrder(both, true)).toEqual(desktop)
	expect(
		mobileOrder(move(both, "badges", { kind: "align", side: 1 }))
	).toEqual(mobileOrder(both))
})

test("saved layouts cannot drop, duplicate, hide required sections or split full-width rows", () => {
	const base = defaults()
	for (const change of [
		{ hidden: ["about"] },
		{ hidden: ["avatar"] },
		{ hidden: ["other"] },
		{ hidden: ["groups", "groups"] },
		{ mobile: ["avatar"] },
		{ rows: [] },
		{ rows: [...base.rows, [[], []]] },
		{ rows: [...base.rows, single("friends")] },
		{ rows: [[["creations"], ["friends"]], ...base.rows.slice(2)] },
		{ rows: [[["creations"]], ...base.rows.slice(1)] },
		{ rows: [...base.rows, null] },
	])
		expect(
			parseLayout(JSON.stringify({ ...base, ...change }))
		).toBeUndefined()
	expect(parseLayout("null")).toBeUndefined()
	expect(parseLayout("")).toBeUndefined()
})

test("empty Featured Game, changing games and removal preserve custom orders", () => {
	const base = defaults()
	expect(restore(base)).toEqual(base)
	const custom = move(base, "groups", { index: 0, kind: "mobile" })
	const empty = setFeaturedGame(custom, null)
	expect(restore(empty)).toEqual(empty)
	expect(empty.mobile).toEqual(["featuredGame", ...mobileOrder(custom)])
	expect(empty.rows[0]).toEqual(single("featuredGame"))
	expect(resetOrder(empty, false)).toBe(empty)
	const paired = move(empty, "featuredGame", {
		kind: "pair",
		peer: "friends",
		side: 1,
	})
	const both = move(paired, "featuredGame", { index: 1, kind: "mobile" })
	both.hidden = ["featuredGame", "groups"]
	const changed = setFeaturedGame(both, 987654321)
	expect(changed).toEqual({ ...both, featuredGame: 987654321 })
	expect(restore(changed)).toEqual(changed)
	expect(setFeaturedGame(changed)).toEqual({ ...custom, hidden: ["groups"] })
})

test("Featured Game requires a valid ID or null and exactly one entry on both devices", () => {
	const base = defaults()
	const added = setFeaturedGame(base, 123456789)
	for (const change of [
		{ featuredGame: undefined },
		{ featuredGame: "123456789" },
		{ featuredGame: -123456789 },
		{ featuredGame: 12345678 },
		{ featuredGame: 1234567890 },
		{ rows: base.rows },
		{ rows: [...added.rows, single("featuredGame")] },
		{ mobile: sections },
		{ mobile: [...sections, "featuredGame", "featuredGame"] },
	])
		expect(
			parseLayout(JSON.stringify({ ...added, ...change }))
		).toBeUndefined()
	expect(restore({ ...base, hidden: ["featuredGame"] })).toBeUndefined()
})

test("dragging across a pair swaps sides and dragging at a row boundary separates", () => {
	const bounds: Geometry = {
		width: 1000,
		zones: [
			{
				bottom: 200,
				columns: [
					[
						{
							bottom: 200,
							key: "badges",
							left: 0,
							top: 0,
							width: 488,
						},
					],
					[
						{
							bottom: 150,
							key: "about",
							left: 512,
							top: 0,
							width: 488,
						},
					],
				],
				top: 0,
			},
			{
				bottom: 500,
				columns: [
					[
						{
							bottom: 500,
							key: "friends",
							left: 0,
							top: 224,
							width: 1000,
						},
					],
					[],
				],
				top: 224,
			},
		],
	}
	expect(target(bounds, false, "badges", 700, 70, 650)).toEqual({
		kind: "align",
		side: 1,
	})
	expect(target(bounds, false, "badges", 500, 214, 450)).toEqual({
		index: 1,
		kind: "row",
	})
	expect(target(bounds, false, "badges", 950, 350, 900)).toEqual({
		kind: "pair",
		peer: "friends",
		side: 1,
	})
	expect(target(bounds, false, "friends", 660, 350, 640)).toBeUndefined()
	expect(target(bounds, false, "badges", 560, 350, 540)?.kind).toBe("row")
	expect(target(bounds, false, "friends", 830, 214, 810)).toEqual({
		index: 1,
		kind: "row",
	})
	expect(target(bounds, false, "inventory", 950, 350, 900)?.kind).toBe("row")
	expect(target(bounds, false, "badges", -150, 120, -200)).toBeUndefined()
})
