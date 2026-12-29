import { createHmac } from "node:crypto"
import { isUsableKey } from "#lib/server/bearer.ts"
import constantTimeEqual from "#lib/server/constantTimeEqual.ts"
import { isTicket } from "#lib/server/ticketList.ts"
import { createToken } from "#lib/server/token.ts"

// Only the signed client join response receives this proof. A replicated character URL is never sufficient.
export function friendProof(ticket: string, key: string): string {
	if (!isTicket(ticket) || !isUsableKey(key)) return ""
	return createHmac("sha256", key)
		.update(`mercury:friends:v1:${ticket}`)
		.digest("base64url")
}

const actions = [
	"sync",
	"send",
	"accept",
	"decline",
	"cancel",
	"unfriend",
] as const
export interface FriendCommand {
	action: (typeof actions)[number]
	placeId: number
	proof: string
	serverTicket: string
	target: string
	ticket: string
	version: string
}

export function validCommand(
	value: unknown,
	key: string
): value is FriendCommand {
	if (!value || typeof value !== "object") return false
	const c = value as Partial<FriendCommand>
	return (
		!!c.action &&
		actions.includes(c.action) &&
		typeof c.placeId === "number" &&
		Number.isSafeInteger(c.placeId) &&
		c.placeId > 0 &&
		isTicket(c.serverTicket) &&
		isTicket(c.ticket) &&
		isTicket(c.proof) &&
		constantTimeEqual(c.proof, friendProof(c.ticket, key)) &&
		(c.action === "sync"
			? c.target === "-"
			: isTicket(c.target) &&
				c.target !== c.ticket &&
				c.target !== "-") &&
		(c.action === "send" || c.action === "sync"
			? c.version === "-"
			: isTicket(c.version) && c.version !== "-")
	)
}

// Opaque, read-only image references. A username, account id, or expired reference never reveals presence.
const previews = new Map<string, { account: string; expires: number }>()
const handles = new Map<string, string>()
const lifetime = 300_000

export function previewFor(account: string, now = Date.now()): string {
	for (const [handle, entry] of previews) {
		if (entry.expires > now && previews.size < 50_000) break
		previews.delete(handle)
		if (handles.get(entry.account) === handle) handles.delete(entry.account)
	}
	const previous = handles.get(account)
	if (previous && (previews.get(previous)?.expires ?? 0) > now + 60_000)
		return previous
	const handle = createToken()
	handles.set(account, handle)
	previews.set(handle, { account, expires: now + lifetime })
	return handle
}

export function previewAccount(
	handle: string,
	now = Date.now()
): string | undefined {
	const entry = previews.get(handle)
	return entry && entry.expires > now ? entry.account : undefined
}
