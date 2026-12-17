// This should be moved to asset thumbnails for every asset on Mercury, but for now we'll use it for the stamper tool (and other games which require it)

import { error, redirect } from "@sveltejs/kit"
import { cachedThumbnail, cacheThumbnail } from "#lib/server/db/assets.ts"
import { ratelimited, tooManyRequests } from "#lib/server/ratelimit.ts"
import { isTrustedRobloxUrl } from "#lib/server/robloxUrl.ts"
import type { RequestEvent } from "./$types"

// The largest size Roblox serves is well under this, and a cap stops a single request asking for an enormous image
const maxDimension = 1024
// Roblox answers quickly, so a slower reply shouldn't hold the client's request open
const thumbnailTimeout = 10_000

const isThumbnailResponse = (
	value: unknown
): value is { data: { imageUrl: string }[] } => {
	if (typeof value !== "object" || value === null || !("data" in value))
		return false
	const { data } = value
	if (!Array.isArray(data)) return false
	const first: unknown = data[0]
	return (
		typeof first === "object" &&
		first !== null &&
		"imageUrl" in first &&
		typeof first.imageUrl === "string"
	)
}

// Positive whole numbers only, so junk values can't fill the cache with records or reach the thumbnails API
function positiveInt(value: string | null, max = Number.MAX_SAFE_INTEGER) {
	const n = Number(value)
	return Number.isSafeInteger(n) && n > 0 && n <= max ? n : null
}

export async function GET({ fetch: f, getClientAddress, url }: RequestEvent) {
	// Each miss reaches Roblox and may write a cache row, so a client can't make unlimited outbound requests
	if (ratelimited("thumbnailAsset", getClientAddress, 60, 120))
		error(429, tooManyRequests)

	const width = positiveInt(url.searchParams.get("wd"), maxDimension)
	const height = positiveInt(url.searchParams.get("ht"), maxDimension)
	const assetId = positiveInt(url.searchParams.get("aid"))
	if (!assetId || !width || !height) error(404, "Asset not found")
	const stringAssetId = assetId.toString()

	const cache = await cachedThumbnail(assetId)
	// The cached URL is for one size, so it can only answer a request for the same size, and only if it is still on a Roblox domain
	if (
		cache &&
		cache.width === width &&
		cache.height === height &&
		isTrustedRobloxUrl(cache.url)
	)
		redirect(302, cache.url, { external: true })

	const params = new URLSearchParams({
		assetIds: stringAssetId,
		format: "Png",
		isCircular: "false",
		returnPolicy: "Placeholder",
		size: `${width}x${height}`,
	})
	const thumb = await f(`https://thumbnails.roblox.com/v1/assets?${params}`, {
		signal: AbortSignal.timeout(thumbnailTimeout),
	}).catch(() => error(502, "Thumbnail service unavailable"))

	if (thumb.status !== 200) error(400, "Invalid asset")

	// A malformed body is reported like any other bad response, not as a server error
	const body: unknown = await thumb.json().catch(() => null)
	if (!isThumbnailResponse(body)) error(400, "Invalid asset")
	const [{ imageUrl }] = body.data
	// Only a Roblox-hosted image is cached and redirected to, so a tampered response can't turn this into an open redirect
	if (!isTrustedRobloxUrl(imageUrl)) error(502, "Invalid thumbnail response")
	// Stored with the size, so a later request for another size doesn't get this URL
	await cacheThumbnail(assetId, { height, url: imageUrl, width })

	redirect(302, imageUrl, { external: true })
}
