import { getLocale, type Locale } from "#lib/paraglide/runtime.js"

export const localeNames: { [_: string]: string } = Object.freeze({
	en: "English",
})

/** Formats a date and time for the active locale, using a stable format rather than each runtime's default. */
export function formatDateTime(
	value: Date | string | number,
	locale: Locale = getLocale(),
	timeZone?: string
): string {
	return new Intl.DateTimeFormat(locale, {
		dateStyle: "medium",
		timeStyle: "short",
		timeZone,
	}).format(new Date(value))
}

/** Formats a date without a time for the active locale. */
export function formatDate(
	value: Date | string | number,
	locale: Locale = getLocale()
): string {
	return new Intl.DateTimeFormat(locale, { dateStyle: "medium" }).format(
		new Date(value)
	)
}

/** Formats a number for the active locale. */
export function formatNumber(
	value: number | bigint,
	options?: Intl.NumberFormatOptions,
	locale: Locale = getLocale()
): string {
	return new Intl.NumberFormat(locale, options).format(value)
}
