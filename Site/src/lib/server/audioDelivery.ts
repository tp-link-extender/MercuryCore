import { audioUploadMaxBytes } from "#lib/audioUpload.ts"
import { readAssetFile } from "#lib/server/assetDelivery.ts"

export { assetVersionMatches as audioVersionMatches } from "#lib/server/assetDelivery.ts"

export const readAudioFile = (
	id: number
): Promise<Uint8Array<ArrayBuffer> | undefined> =>
	readAssetFile(id, audioUploadMaxBytes)

/** Responds to a browser playback or seek request with at most a single range. */
export function audioResponse(
	request: Request,
	bytes: Uint8Array<ArrayBuffer>
): Response {
	const headers = new Headers({
		"Accept-Ranges": "bytes",
		"Cache-Control": "private, no-store",
		"Content-Length": String(bytes.length),
		"Content-Type": "audio/ogg",
		"Cross-Origin-Resource-Policy": "same-origin",
	})
	if (request.method === "HEAD") return new Response(null, { headers })

	const range = request.headers.get("range")
	const match = range?.match(/^bytes=(\d*)-(\d*)$/i)
	if (!match || request.headers.has("if-range"))
		return new Response(bytes, { headers })
	const [, first, last] = match
	if (!first && !last) return new Response(bytes, { headers })

	const start = first
		? Number(first)
		: Math.max(0, bytes.length - Number(last))
	const end =
		first && last
			? Math.min(Number(last), bytes.length - 1)
			: bytes.length - 1
	if (first && last && Number(last) < start)
		return new Response(bytes, { headers })
	if (start >= bytes.length) {
		headers.set("Content-Range", `bytes */${bytes.length}`)
		headers.set("Content-Length", "0")
		return new Response(null, { headers, status: 416 })
	}
	const partial = bytes.subarray(start, end + 1)
	headers.set("Content-Range", `bytes ${start}-${end}/${bytes.length}`)
	headers.set("Content-Length", String(partial.length))
	return new Response(partial, { headers, status: 206 })
}
