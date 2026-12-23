const formatter = new Intl.DateTimeFormat("en-GB", {
	day: "numeric",
	month: "numeric",
	year: "numeric",
})

/** Formats a date in the visitor's time zone, using their locale for timestamps. */
export function formatLocalDate(
	date: Date | number | string,
	withTime = false
): string {
	const value = date instanceof Date ? date : new Date(date)
	return withTime ? value.toLocaleString() : formatter.format(value)
}
