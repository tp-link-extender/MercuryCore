// Images are revalidated on every use rather than cached for a fixed time, so a re-rendered or re-uploaded image shows at once. The ETag means an unchanged image is a 304 with no body
const cacheControl = "private, no-cache"
// A versioned image's URL changes when the image does, so the browser never needs to ask again
const immutableCacheControl = "private, max-age=31536000, immutable"

const etagOf = (file: Bun.BunFile): string =>
	`"${file.size}-${file.lastModified}"`

// Strips the weak prefix, as weak comparison is what caches use for a conditional request
const matches = (header: string, etag: string): boolean =>
	header
		.split(",")
		.map(value => value.trim().replace(/^W\//, ""))
		.some(value => value === "*" || value === etag)

/**
 * Responds with an image file, or a 304 when the browser already has this version of it.
 * The ETag is built from the file's size and modification time, so the file isn't read to answer a request that doesn't need it.
 * @param request The request being answered, which may carry an If-None-Match header.
 * @param file An existing file to respond with.
 * @param versioned Whether the URL carries the file's version, so the browser can keep the image for as long as the URL is used.
 */
export function imageResponse(
	request: Request,
	file: Bun.BunFile,
	versioned = false
): Response {
	const etag = etagOf(file)
	const headers = {
		"Cache-Control": versioned ? immutableCacheControl : cacheControl,
		ETag: etag,
	}

	const ifNoneMatch = request.headers.get("if-none-match")
	if (ifNoneMatch && matches(ifNoneMatch, etag))
		return new Response(null, { headers, status: 304 })

	return new Response(file, { headers })
}
