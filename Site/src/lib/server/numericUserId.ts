import { createHash } from "node:crypto"

/**
 * Derives the 32-bit signed numeric user id a game client uses for a user, without storing another field on every user.
 * The result is a positive signed 32-bit integer (range 2 to 2^31-1), so older clients that treat ids as signed show it correctly.
 * As with any fixed-size hash there is a small collision chance once a platform has many users (about 1% at 6,500 users); a collision would make two users share a numeric id in game.
 */
export const numericUserId = (id: string): number => {
	const hash = createHash("sha256").update(`mercury:user:${id}`).digest()
	const value = hash.readUInt32BE(0) & 0x7fffffff
	return (value % 2147483646) + 2
}
