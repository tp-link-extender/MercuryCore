const formatter = new Intl.DateTimeFormat("en-GB", {
	day: "numeric",
	month: "numeric",
	timeZone: "UTC",
	year: "numeric",
})

/** Formats a place date as a day/month/year string. The locale and time zone are fixed so the server and client render the same text. */
export const formatPlaceDate = (date: Date | number | string): string =>
	formatter.format(new Date(date))
