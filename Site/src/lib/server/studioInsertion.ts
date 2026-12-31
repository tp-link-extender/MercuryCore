import { createHmac } from "node:crypto"
import { isUsableKey } from "./bearer.ts"
import constantTimeEqual from "./constantTimeEqual.ts"
import { hashToken } from "./token.ts"

// Studio 2013 uses a separate cookie store for CEF. Only its native asset loader needs this scoped key.
const insertionKey = (sessionId: string, key: string): string =>
	createHmac("sha256", key)
		.update(`mercury:studio-insert:v1:${sessionId}`)
		.digest("hex")

export function studioInsertGrant(
	session: string,
	key: string
): string | undefined {
	if (!session || !isUsableKey(key)) return
	const sessionId = hashToken(session)
	return `${sessionId}.${insertionKey(sessionId, key)}`
}

// The fixed-width slot lets Mariner replace the proof in the engine's existing URL buffer.
export const studioProofSlot = "0".repeat(140)

export function studioInsertSession(
	assetId: number,
	proof: string,
	key: string,
	now = Date.now()
): string | undefined {
	if (!isUsableKey(key)) return
	const match = /^([a-f0-9]{64})\.(\d{10})\.([a-f0-9]{64})$/.exec(proof)
	if (!match) return
	const [, sessionId, timestamp, signature] = match
	if (Math.abs(Math.floor(now / 1000) - Number(timestamp)) > 60) return
	const expected = createHmac("sha256", insertionKey(sessionId, key))
		.update(`${assetId}:${timestamp}`)
		.digest("hex")
	if (constantTimeEqual(signature, expected)) return sessionId
}
