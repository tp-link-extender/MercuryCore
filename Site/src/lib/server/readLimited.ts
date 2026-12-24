/** Thrown when a body is larger than allowed. */
export class TooLargeError extends Error {
	override name = "TooLargeError"

	constructor(readonly limit: number) {
		super(`Body is larger than ${limit} bytes`)
	}
}

// Not waited for, as Bun never finishes cancelling the body of a request that wraps another one, which every request from the adapter does
function cancel(stream: { cancel: () => Promise<void> } | null): void {
	stream?.cancel().catch(() => {})
}

/**
 * Reads the body of a request or response, stopping as soon as it passes `limit` bytes instead of buffering all of it.
 * @throws TooLargeError if the body (or its Content-Length) is over the limit.
 */
export async function readLimited(
	res: Request | Response,
	limit: number
): Promise<Uint8Array<ArrayBuffer>> {
	const length = Number(res.headers.get("Content-Length"))
	if (length > limit) {
		cancel(res.body)
		throw new TooLargeError(limit)
	}
	if (!res.body) return new Uint8Array()

	// The stream is read through its reader, as the reader holds the stream's lock and is what has to cancel it
	const reader = res.body.getReader()
	const chunks: Uint8Array[] = []
	let size = 0
	for (;;) {
		const { done, value } = await reader.read()
		if (done) break
		size += value.byteLength
		if (size > limit) {
			cancel(reader)
			throw new TooLargeError(limit)
		}
		chunks.push(value)
	}

	const out = new Uint8Array(size)
	let offset = 0
	for (const chunk of chunks) {
		out.set(chunk, offset)
		offset += chunk.byteLength
	}
	return out
}
