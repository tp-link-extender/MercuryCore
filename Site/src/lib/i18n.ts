import { m } from "#lib/paraglide/messages.js"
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

const relativeUnits: readonly [Intl.RelativeTimeFormatUnit, number][] =
	Object.freeze([
		["year", 365 * 86400e3],
		["month", 30 * 86400e3],
		["day", 86400e3],
		["hour", 3600e3],
		["minute", 60e3],
	])

/** Formats a date and time relative to another, such as "3 days ago" or "in 2 hours". Times less than a minute apart are "just now". */
export function formatRelative(
	value: Date | string | number,
	now: number,
	locale: Locale = getLocale()
): string {
	const difference = new Date(value).getTime() - now
	const unit = relativeUnits.find(([, size]) => Math.abs(difference) >= size)
	if (!unit) return m.common_just_now({}, { locale })
	const [name, size] = unit
	return new Intl.RelativeTimeFormat(locale).format(
		Math.trunc(difference / size),
		name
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

/** Labels which are translated each time they are read, so module-level objects follow the locale of the current request. */
export const lazyLabels = <K extends string | number>(
	messages: {
		[key in K]: () => string
	}
): { [key in K]: string } =>
	Object.freeze(
		Object.defineProperties(
			{},
			Object.fromEntries(
				Object.entries<() => string>(messages).map(([key, message]) => [
					key,
					{ enumerable: true, get: () => message() },
				])
			)
			// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the getters are defined for every key of messages
		) as { [key in K]: string }
	)
