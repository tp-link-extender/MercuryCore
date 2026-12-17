const numbers = new Intl.NumberFormat("en-GB")

export function resultRange(
	offset: number,
	length: number,
	total: number
): string {
	const range =
		length > 0
			? `${numbers.format(offset + 1)}-${numbers.format(offset + length)}`
			: "0"
	return `${range} of ${numbers.format(total)}`
}
