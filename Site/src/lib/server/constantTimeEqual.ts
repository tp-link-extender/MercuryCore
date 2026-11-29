import { timingSafeEqual } from "node:crypto"

/**
 * Compares two secrets in constant time, so the time taken doesn't reveal how much of one was guessed right.
 * Missing or empty values never match, so an absent ticket or key can't authorise anything.
 */
export default function constantTimeEqual(
	a: string | null | undefined,
	b: string | null | undefined
): boolean {
	if (!a || !b) return false

	const ah = Buffer.from(a)
	const bh = Buffer.from(b)
	if (ah.byteLength !== bh.byteLength) return false
	return timingSafeEqual(ah, bh)
}
