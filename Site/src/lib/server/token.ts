import { createHash, randomBytes } from "node:crypto"

/** Creates a secret token, such as for a session or for account recovery, with 256 bits of randomness. It's 43 characters long, using the base64url alphabet. */
export const createToken = (): string => randomBytes(32).toString("base64url")

/** Hashes a token for storage and lookup, so the database never holds a usable token. */
export const hashToken = (token: string): string =>
	createHash("sha256").update(token).digest("hex")
