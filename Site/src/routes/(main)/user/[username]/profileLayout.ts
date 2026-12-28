import { assetRegex } from "#lib/paramTests.ts"

export const sections = [
	"creations",
	"friends",
	"avatar",
	"about",
	"badges",
	"groups",
	"inventory",
] as const
export type Section = (typeof sections)[number] | "featuredGame"
export type Column = 0 | 1
export type Row = [Section[], Section[]]

export type BannerChange =
	| { kind: "upload"; files: FileList }
	| { kind: "place"; id: number }
	| { kind: "default" }

export interface Layout {
	// Absent means removed. Null keeps the component on a profile with no public games.
	featuredGame?: number | null
	hidden: Section[]
	mobile: Section[] | null
	rows: Row[]
}

export const canPair = (key: Section): boolean =>
	key !== "creations" && key !== "inventory"

export const staysHalfWidth = (key: Section): boolean =>
	key === "avatar" || key === "about" || key === "featuredGame"

export const usesColumns = (row: Row): boolean =>
	row[0].length + row[1].length > 1 || staysHalfWidth(row[0][0] ?? row[1][0])

export const canHide = (key: Section): boolean =>
	key !== "avatar" && key !== "about"

export const single = (key: Section, side: Column = 0): Row =>
	side ? [[], [key]] : [[key], []]

export const defaults = (): Layout => ({
	hidden: [],
	mobile: null,
	rows: [
		single("creations"),
		single("friends"),
		[["avatar", "about"], ["badges"]],
		single("groups"),
		single("inventory"),
	],
})

export const mobileOrder = (layout: Layout): Section[] =>
	layout.mobile ?? layout.rows.flat(2)

export const rowOf = (rows: Row[], key: Section): number =>
	rows.findIndex(([left, right]) => left.includes(key) || right.includes(key))

export const sideOf = (row: Row, key: Section): Column =>
	row[1].includes(key) ? 1 : 0

export const occupied = ([left, right]: Row): boolean =>
	left.length + right.length > 0

export const desktopGap = 24

// Persist the same row boundaries that mobile inherits when it follows desktop.
export function desktopLayout(
	layout: Layout,
	heights: { [key in Section]?: number }
): Layout {
	const rows = desktopRows(layout.rows, heights)
	return rows.length === layout.rows.length ? layout : { ...layout, rows }
}

// Keep short sections stacked beside a tall neighbour, then give unopposed lists their own rows.
export function desktopRows(
	rows: Row[],
	heights: { [key in Section]?: number }
): Row[] {
	return rows.flatMap((row): Row[] => {
		for (const side of [0, 1] as const) {
			const column = row[side]
			if (column.length < 2) continue
			const opposite = row[1 - side]
			const bottom = opposite.reduce(
				(y, key) =>
					y + (heights[key] ?? Number.POSITIVE_INFINITY) + desktopGap,
				-desktopGap
			)
			let top = 0
			for (const [index, key] of column.entries()) {
				if (top >= bottom && !staysHalfWidth(key)) {
					const head: Row = [row[0], row[1]]
					head[side] = column.slice(0, index)
					const tail = column
						.slice(index)
						.map(item =>
							single(item, staysHalfWidth(item) ? side : 0)
						)
					return occupied(head) ? [head, ...tail] : tail
				}
				if (heights[key] === undefined && opposite.length) break
				top += (heights[key] ?? 0) + desktopGap
			}
		}
		return [row]
	})
}

const remove = (rows: Row[], key: Section): Row[] =>
	rows.map(
		([left, right]): Row => [
			left.filter(item => item !== key),
			right.filter(item => item !== key),
		]
	)

export function setFeaturedGame(layout: Layout, id?: number | null): Layout {
	if (layout.featuredGame === id) return layout
	if (id === undefined) {
		const { featuredGame, ...rest } = layout
		return {
			...rest,
			hidden: layout.hidden.filter(key => key !== "featuredGame"),
			mobile:
				layout.mobile?.filter(key => key !== "featuredGame") ?? null,
			rows: remove(layout.rows, "featuredGame").filter(occupied),
		}
	}
	if (layout.featuredGame !== undefined)
		return { ...layout, featuredGame: id }
	return {
		...layout,
		featuredGame: id,
		mobile: layout.mobile && ["featuredGame", ...layout.mobile],
		rows: [single("featuredGame"), ...layout.rows],
	}
}

export function parseLayout(value?: string): Layout | undefined {
	if (!value || value.length > 512) return
	try {
		const parsed = JSON.parse(value)
		const { beside, avatar, mobile, hidden, featuredGame } = parsed
		let rows: Row[] = parsed.rows
		if (!Array.isArray(rows)) return
		const expected: Section[] = [...sections]
		if (featuredGame !== undefined) {
			if (
				featuredGame !== null &&
				(typeof featuredGame !== "number" ||
					!assetRegex.test(String(featuredGame)))
			)
				return
			expected.push("featuredGame")
		}
		const complete = (list: unknown[]): boolean =>
			list.length === expected.length &&
			expected.every(key => list.includes(key))

		// Older profiles stored a single stack beside Avatar.
		if (beside !== undefined || avatar !== undefined) {
			if (
				!Array.isArray(beside) ||
				!parsed.rows.every((key: unknown) => typeof key === "string") ||
				!beside.every(
					key =>
						canPair(key) &&
						key !== "avatar" &&
						key !== "featuredGame"
				) ||
				(avatar !== "left" && avatar !== "right")
			)
				return
			rows = parsed.rows.map((key: Section): Row => {
				if (key !== "avatar") return single(key)
				return avatar === "left" ? [[key], beside] : [beside, [key]]
			})
		}
		if (
			!rows.every(
				row =>
					Array.isArray(row) &&
					row.length === 2 &&
					row.every(Array.isArray) &&
					occupied(row) &&
					(row.flat().length === 1 || row.flat().every(canPair))
			) ||
			!complete(rows.flat(2))
		)
			return
		if (mobile !== null && (!Array.isArray(mobile) || !complete(mobile)))
			return
		if (
			!Array.isArray(hidden) ||
			hidden.length !== new Set(hidden).size ||
			!hidden.every(key => expected.includes(key) && canHide(key))
		)
			return
		return { featuredGame, hidden, mobile, rows }
	} catch {
		return
	}
}

export function resetOrder(layout: Layout, mobile: boolean): Layout {
	if (mobile) return layout.mobile ? { ...layout, mobile: null } : layout
	const base = setFeaturedGame(defaults(), layout.featuredGame)
	if (JSON.stringify(layout.rows) === JSON.stringify(base.rows)) return layout
	return { ...layout, rows: base.rows }
}

export type Destination =
	| { kind: "mobile"; index: number }
	| { kind: "row"; index: number; side?: Column }
	| { kind: "stack"; row: number; side: Column; index: number }
	| { kind: "align"; side: Column }
	| { kind: "pair"; peer: Section; side: Column }
	| { kind: "shift"; index: number }

function pair(
	layout: Layout,
	key: Section,
	peer: Section,
	side: Column
): Layout {
	const rows = layout.rows.slice()
	const from = rowOf(rows, key)
	const to = rowOf(rows, peer)
	if (key === peer || !canPair(peer) || to < 0) return layout
	const source = rows[from]
	const target = rows[to]
	if (from === to && sideOf(source, key) !== sideOf(target, peer)) {
		if (sideOf(source, key) === side) return layout
		const swap = (item: Section): Section =>
			item === key ? peer : item === peer ? key : item
		rows[from] = [source[0].map(swap), source[1].map(swap)]
		return { ...layout, rows }
	}
	const joined: Row = side ? [[peer], [key]] : [[key], [peer]]
	if (from !== to && [...source, ...target].every(col => col.length === 1)) {
		// Keep two occupied rows full when swapping partners.
		const other = target[sideOf(target, peer) ? 0 : 1]
		rows[from] = sideOf(source, key)
			? [source[0], other]
			: [other, source[1]]
		rows[to] = joined
		return { ...layout, rows }
	}
	const remaining = remove(remove(rows, key), peer)
	remaining.splice(to + Number(target.flat().indexOf(peer) > 0), 0, joined)
	return { ...layout, rows: remaining.filter(occupied) }
}

// Row boundaries refer to the original layout. Stack and mobile indices exclude the moving item.
export function move(layout: Layout, key: Section, to: Destination): Layout {
	const from = rowOf(layout.rows, key)
	if (from < 0) return layout
	if (to.kind === "mobile") {
		const list = mobileOrder(layout)
		if (list.indexOf(key) === to.index) return layout
		const mobile = list.filter(item => item !== key)
		mobile.splice(to.index, 0, key)
		return { ...layout, mobile }
	}
	const source = layout.rows[from]
	const side = sideOf(source, key)
	if (to.kind === "shift") {
		const rows = layout.rows.slice()
		rows.splice(from, 1)
		rows.splice(to.index, 0, source)
		return { ...layout, rows }
	}
	if (to.kind === "row") {
		const rows = remove(layout.rows, key)
		rows.splice(
			to.index,
			0,
			single(key, staysHalfWidth(key) ? (to.side ?? side) : 0)
		)
		return { ...layout, rows: rows.filter(occupied) }
	}
	if (!canPair(key)) return layout
	if (to.kind === "pair") return pair(layout, key, to.peer, to.side)
	if (to.kind === "align") {
		if (!usesColumns(source) || side === to.side) return layout
		if (source[side].length > 1)
			return move(layout, key, {
				index: source[side].indexOf(key),
				kind: "stack",
				row: from,
				side: to.side,
			})
		if (source[to.side].length)
			return pair(layout, key, source[to.side][0], to.side)
		const rows = layout.rows.slice()
		rows[from] = single(key, to.side)
		return { ...layout, rows }
	}
	if (to.kind !== "stack" || !layout.rows[to.row]?.flat().every(canPair))
		return layout
	const rows = remove(layout.rows, key)
	rows[to.row][to.side].splice(to.index, 0, key)
	return { ...layout, rows: rows.filter(occupied) }
}
