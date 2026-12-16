const formatter = new Intl.DateTimeFormat("en-GB", {
	day: "numeric",
	month: "numeric",
	year: "numeric",
})

/** Formats a place date as a day/month/year string in the time zone of the browser running it. Only call it in the browser, since the server's time zone isn't the visitor's. */
export const formatPlaceDate = (date: Date | number | string): string =>
	formatter.format(new Date(date))
