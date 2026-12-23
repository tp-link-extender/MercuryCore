import {
	createSessionToken,
	hashSessionToken,
} from "#lib/server/sessionToken.ts"

interface Download { data: Uint8Array<ArrayBuffer>; scripts: boolean }
const pending = new Map<
	string,
	Download & { expires: number; userId: string }
>()
let bytes = 0

function remove(key: string, entry: Download): void {
	pending.delete(key)
	bytes -= entry.data.byteLength
}

// CEF and the 2013 content loader have separate cookie jars. Grant one read of this exact snapshot.
export function issueDownload(
	userId: string,
	file: Download,
	now = Date.now()
): string | undefined {
	// Cancelled drags never reach the loader. Retain at most two outstanding grants per account.
	let previous: string | undefined
	for (const [key, entry] of pending) 
		if (entry.expires <= now) remove(key, entry)
		else if (entry.userId === userId) {
			if (previous) {
				const older = pending.get(previous)
				if (older) remove(previous, older)
			}
			previous = key
		}
	
	if (pending.size >= 128 || bytes + file.data.byteLength > 64 * 1024 * 1024)
		return
	const ticket = createSessionToken()
	pending.set(hashSessionToken(ticket), {
		...file,
		expires: now + 45_000,
		userId,
	})
	bytes += file.data.byteLength
	return ticket
}

export function takeDownload(
	ticket: string,
	now = Date.now()
): Download | undefined {
	if (!/^[\w-]{43}$/.test(ticket)) return
	const key = hashSessionToken(ticket)
	const entry = pending.get(key)
	if (!entry) return
	remove(key, entry)
	if (entry.expires > now) return entry
}

export function instanceResponse(data: Uint8Array<ArrayBuffer>): Response {
	return new Response(data, {
		headers: {
			"cache-control": "private, no-store, no-transform",
			"content-length": String(data.byteLength),
			"content-type": "application/octet-stream",
			"x-content-type-options": "nosniff",
		},
	})
}
