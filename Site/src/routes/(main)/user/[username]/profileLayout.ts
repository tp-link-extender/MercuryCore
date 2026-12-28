export const sections = [
	"creations",
	"friends",
	"avatar",
	"about",
	"badges",
	"groups",
	"inventory",
] as const
export type Section = (typeof sections)[number]
export type Side = "left" | "right"

export type BannerChange =
	| { kind: "upload"; files: FileList }
	| { kind: "place"; id: number }
	| { kind: "default" }

export interface Layout {
	avatar: Side
	beside: Section[]
	hidden: Section[]
	mobile: Section[] | null
	rows: Section[]
}

export const defaults = (): Layout => ({
	avatar: "left",
	beside: ["about", "badges"],
	hidden: [],
	mobile: null,
	rows: ["creations", "friends", "avatar", "groups", "inventory"],
})

export const canPair = (key: Section): boolean =>
	key === "about" || key === "badges" || key === "friends" || key === "groups"

export const canHide = (key: Section): boolean =>
	key !== "avatar" && key !== "about"

const complete = (list: unknown[]): boolean =>
	list.length === sections.length && sections.every(key => list.includes(key))

export function parseLayout(value?: string): Layout | undefined {
	if (!value || value.length > 512) return
	try {
		const parsed = JSON.parse(value)
		const { rows, beside, avatar, mobile, hidden } = parsed
		if (
			!Array.isArray(rows) ||
			!Array.isArray(beside) ||
			!complete([...rows, ...beside]) ||
			!beside.every(canPair)
		)
			return
		if (avatar !== "left" && avatar !== "right") return
		if (mobile !== null && (!Array.isArray(mobile) || !complete(mobile)))
			return
		if (
			!Array.isArray(hidden) ||
			hidden.length !== new Set(hidden).size ||
			!hidden.every(key => sections.includes(key) && canHide(key))
		)
			return
		return { avatar, beside, hidden, mobile, rows }
	} catch {
		return
	}
}

export const mobileOrder = (layout: Layout): Section[] =>
	layout.mobile ??
	layout.rows.flatMap(key =>
		key === "avatar" ? [key, ...layout.beside] : [key]
	)

export function resetOrder(layout: Layout, mobile: boolean): Layout {
	if (mobile) return layout.mobile ? { ...layout, mobile: null } : layout
	const base = defaults()
	if (
		layout.avatar === base.avatar &&
		base.rows.every((key, index) => layout.rows[index] === key) &&
		base.beside.every((key, index) => layout.beside[index] === key)
	)
		return layout
	return { ...base, hidden: layout.hidden, mobile: layout.mobile }
}

export type Lane = "rows" | "beside" | "mobile"

export interface Destination {
	avatar?: Side
	index: number
	lane: Lane
}

// The insertion index is relative to the list with the dragged item removed.
export function move(
	layout: Layout,
	key: Section,
	{ lane, index, avatar }: Destination
): Layout {
	if (lane === "beside" && !canPair(key)) return layout
	const without = (list: Section[]): Section[] =>
		list.filter(item => item !== key)
	if (lane === "mobile") {
		const mobile = without(mobileOrder(layout))
		mobile.splice(index, 0, key)
		return { ...layout, mobile }
	}

	const next = {
		...layout,
		avatar: avatar ?? layout.avatar,
		beside: without(layout.beside),
		rows: without(layout.rows),
	}
	next[lane].splice(index, 0, key)
	return next
}
