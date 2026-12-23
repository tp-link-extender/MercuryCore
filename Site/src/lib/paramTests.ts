export const intRegex = /^\d+$/
export const assetRegex = /^\d{9}$/
export const idRegex = /^[0-9a-z]{20}$/

/** Parses a positive decimal query parameter within the supplied inclusive limit. */
export function positiveInt(
	value: string | null,
	max = Number.MAX_SAFE_INTEGER
): number | null {
	if (!value || !intRegex.test(value)) return null
	const n = Number(value)
	return Number.isSafeInteger(n) && n > 0 && n <= max ? n : null
}
