import { createHash, randomBytes } from "node:crypto"

/** Creates a new session token, with 256 bits of randomness. It's 43 characters long, using the base64url alphabet. */
export const createSessionToken = (): string =>
	randomBytes(32).toString("base64url")

/** Hashes a session token for storage and lookup, so the database never holds a usable token. */
export const hashSessionToken = (token: string): string =>
	createHash("sha256").update(token).digest("hex")
