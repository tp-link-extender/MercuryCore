import { formatNumber } from "#lib/i18n.ts"
import { m } from "#lib/paraglide/messages.js"

export function resultRange(
	offset: number,
	length: number,
	total: number
): string {
	const range =
		length > 0
			? `${formatNumber(offset + 1)}-${formatNumber(offset + length)}`
			: "0"
	return m.lib_result_range({ range, total: formatNumber(total) })
}
