import { rename, statfs, utimes } from "node:fs/promises"
import { error } from "@sveltejs/kit"
import { evictOldest, maxAssetCacheSize } from "#lib/server/assetCache.ts"
import { assetResponse, substituteURLs } from "#lib/server/assetResponse.ts"
import { FixedWindow } from "#lib/server/fixedWindow.ts"
import { readLimited, TooLargeError } from "#lib/server/readLimited.ts"
import {
	fetchTrustedRobloxUrl,
	isTrustedRobloxUrl,
} from "#lib/server/robloxUrl.ts"
import { OPEN_CLOUD_KEY } from "$app/env/private"

const isAssetDelivery = (value: unknown): value is { location: string } =>
	typeof value === "object" &&
	value !== null &&
	"location" in value &&
	typeof value.location === "string"

// Limits for assets that aren't cached yet, as each one costs Open Cloud quota and disk space. Cached assets aren't limited.
const maxAssetSize = 50 * 1024 * 1024
// New assets aren't cached once free disk space drops below this, so the cache can't fill the disk
const minFreeSpace = 5 * 1024 * 1024 * 1024
// A gameserver loads every asset in a place from one address, so this is generous
const perAddress = Object.freeze({ max: 300, windowMs: 60_000 })
// Across every address, so the quota can't be spent by spreading requests over many addresses
const overall = Object.freeze({ max: 600, windowMs: 60_000 })
const fetchWindows = new FixedWindow()
const cacheDirectory = "../data/assetcache"
// Serialised so concurrent writes can't both count the cache as under the limit
let pruneQueue: Promise<unknown> = Promise.resolve()
const pruneCache = (keepName: string) => {
	pruneQueue = pruneQueue
		.then(() => evictOldest(cacheDirectory, maxAssetCacheSize, keepName))
		.catch(err => console.error("Failed to prune asset cache", err))
	return pruneQueue
}
// Fetches in progress, so many requests for the same new asset share one fetch
const inFlight = new Map<
	number,
	Promise<Uint8Array<ArrayBuffer> | string | undefined>
>()

async function hasFreeSpace(): Promise<boolean> {
	try {
		const { bavail, bsize } = await statfs("../data")
		return bavail * bsize >= minFreeSpace
	} catch {
		return false
	}
}

async function fetchOpenCloudAsset(
	f: typeof globalThis.fetch,
	id: number,
	cachepath: string
) {
	const req = await f(
		`https://apis.roblox.com/asset-delivery-api/v1/assetId/${id}`,
		{ headers: { "X-API-Key": OPEN_CLOUD_KEY }, redirect: "error" }
	)
	if (!req.ok) return

	const json: unknown = await req.json()
	if (!isAssetDelivery(json)) return
	const { location } = json
	// Only a Roblox-hosted https URL is fetched, so a tampered response can't make this request an internal address
	if (!location || !isTrustedRobloxUrl(location)) return

	const res = await fetchTrustedRobloxUrl(f, location)
	if (!res.ok) return

	const body = await readLimited(res, maxAssetSize)
	const script = await substituteURLs(new Response(body))
	if (!(await hasFreeSpace())) {
		console.error(
			`Not caching Open Cloud asset ${id}: less than ${minFreeSpace} bytes of disk space free`
		)
		return script
	}
	// Written whole to a temporary file first, so a failed write never leaves a partial asset in the cache
	const temp = `${cachepath}.${crypto.randomUUID()}.tmp`
	await Bun.write(temp, script)
	await rename(temp, cachepath)
	await pruneCache(String(id))
	return script
}

/** Loads a Roblox asset from the cache, or from Open Cloud if it is not cached yet. */
export async function loadOpenCloudAsset(
	f: typeof globalThis.fetch,
	id: number,
	address: string
): Promise<Response | undefined> {
	const cachepath = `${cacheDirectory}/${id}`
	const file = Bun.file(cachepath)
	if (await file.exists()) {
		console.log("Serving cached Open Cloud", id)
		// Mark the cache entry as recently used so eviction keeps hot assets
		const now = new Date()
		utimes(cachepath, now, now).catch(() => {})
		return assetResponse(new Uint8Array(await file.arrayBuffer()))
	}

	let pending = inFlight.get(id)
	if (!pending) {
		const now = Date.now()
		if (
			!fetchWindows.hit(
				address,
				perAddress.windowMs,
				perAddress.max,
				now
			) ||
			!fetchWindows.hit("\0overall", overall.windowMs, overall.max, now)
		)
			error(429, "Too many requests")

		pending = fetchOpenCloudAsset(f, id, cachepath).finally(() =>
			inFlight.delete(id)
		)
		inFlight.set(id, pending)
	}

	try {
		const script = await pending
		if (!script) return

		console.log("Serving Open Cloud", id)
		return assetResponse(script)
	} catch (e) {
		if (e instanceof TooLargeError) {
			console.error(`Open Cloud asset ${id} is too large`)
			error(413, "Asset is too large")
		}
		console.error(e)
		error(500, "Failed to fetch Open Cloud asset")
	}
}
