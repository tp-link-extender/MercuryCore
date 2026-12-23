/**
 * Keeps a flag a number when it was one and the new value is one too, since the client reads some flags that way. Anything else is kept as the text given.
 * @param current The flag's value now, if it has one.
 * @param raw The value the admin entered.
 */
export const coerceFlag = (
	current: string | number | boolean | undefined,
	raw: string
): string | number => {
	const isNumber =
		typeof current === "number" &&
		raw.trim() !== "" &&
		Number.isFinite(Number(raw))
	return isNumber ? Number(raw) : raw
}
