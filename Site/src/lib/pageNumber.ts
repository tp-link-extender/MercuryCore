/**
 * Reads a page number from a query string value.
 * Values such as "1e309" (Infinity), "abc" (NaN) or a negative number would reach the database as the START offset, so they are sent to the first page instead.
 */
export const pageNumber = (value: string | null | undefined): number => {
	const parsed = Math.round(Number(value || "1"))
	return Number.isSafeInteger(parsed) && parsed >= 1 ? parsed : 1
}
