import { createHash } from "node:crypto"
import { rename, statfs, utimes } from "node:fs/promises"
import { error } from "@sveltejs/kit"
import { assetRegex, idRegex, intRegex } from "#lib/paramTests.ts"
import { evictOldest, maxAssetCacheSize } from "#lib/server/assetCache.ts"
import { fileVersionMatches, readMeshFile } from "#lib/server/assetDelivery.ts"
import {
	audioVersionMatches,
	readAudioFile,
} from "#lib/server/audioDelivery.ts"
import config from "#lib/server/config.ts"
import constantTimeEqual from "#lib/server/constantTimeEqual.ts"
import { type AssetFind, assetFind } from "#lib/server/db/catalog.ts"
import { meshRenderDownloadHash } from "#lib/server/db/renders.ts"
import { FixedWindow } from "#lib/server/fixedWindow.ts"
import { readModelFile } from "#lib/server/modelDelivery.ts"
import { authorisePlaceDownload } from "#lib/server/placeDownload.ts"
import { readPlaceFileFormat } from "#lib/server/placeFile.ts"
import { clientAddress } from "#lib/server/ratelimit.ts"
import { readLimited, TooLargeError } from "#lib/server/readLimited.ts"
import {
	fetchTrustedRobloxUrl,
	isTrustedRobloxUrl,
} from "#lib/server/robloxUrl.ts"
import {
	readScriptFile,
	scriptDeliveryAllowed,
} from "#lib/server/scriptDelivery.ts"
import { hashSessionToken } from "#lib/server/sessionToken.ts"
import { isPublishingAsset } from "#lib/server/stagedAssetFile.ts"
import { isXML } from "#lib/server/xml.ts"
import { substituteRobloxAssetUrls } from "#lib/server/xmlTemplate.ts"
import { OPEN_CLOUD_KEY } from "$app/env/private"
import type { RequestEvent } from "./$types"

const headers = (digest: string) => ({
	"Content-Disposition": `attachment; filename="${digest}"`,
	"Content-Type": "binary/octet-stream",
})

const response = (file: string | Uint8Array<ArrayBuffer>): Response =>
	new Response(file, {
		headers: headers(createHash("md5").update(file).digest("hex")),
	})

const isAssetDelivery = (value: unknown): value is { location: string } =>
	typeof value === "object" &&
	value !== null &&
	"location" in value &&
	typeof value.location === "string"

const rewriteAssetUrls = (xml: string): string =>
	substituteRobloxAssetUrls(xml, `${config.Domain}/asset`)

// Only substitute if it's an XML file (re-encoding image files tends to corrupt them)
async function substituteURLs(file: Bun.BunFile | Response) {
	const buf = await file.arrayBuffer()
	if (!isXML(buf)) return new Uint8Array(buf)

	return rewriteAssetUrls(new TextDecoder().decode(buf))
}

async function loadPrivilegedAsset(id: number) {
	const file = Bun.file(`../data/server/assets/${id}`)
	if (!(await file.exists())) return

	// Privileged assets don't need their URLs substituted

	console.log("Serving privileged", id)
	return response(new Uint8Array(await file.arrayBuffer()))
}

async function meshRenderAllowed(
	id: number,
	version: string,
	url: URL
): Promise<boolean> {
	const render = url.searchParams.get("render")
	const ticket = url.searchParams.get("downloadTicket")
	return Boolean(
		render &&
			idRegex.test(render) &&
			ticket &&
			constantTimeEqual(
				hashSessionToken(ticket),
				await meshRenderDownloadHash(render, id, version)
			)
	)
}

async function loadUserAsset(
	id: number,
	url: URL,
	file: Bun.BunFile,
	asset: AssetFind | undefined
) {
	if (asset?.type === 5 || asset?.type === 10) {
		if (asset.visibility !== "Visible" || isPublishingAsset(id))
			error(404, "Not Found")
		const bytes =
			asset.type === 5
				? await readScriptFile(id, asset.fileVersion == null)
				: await readModelFile(
						id,
						"Visible",
						asset.fileVersion ?? "legacy"
					)
		if (!bytes) error(404, "Not Found")
		if (asset.type === 5) {
			const current = await assetFind(id)
			if (
				isPublishingAsset(id) ||
				(current?.fileVersion ?? undefined) !==
					(asset.fileVersion ?? undefined) ||
				!scriptDeliveryAllowed(current, bytes)
			)
				error(404, "Not Found")
		}
		const download = response(
			asset.type === 10 &&
				(await readPlaceFileFormat(new Blob([bytes]))) === "xml"
				? rewriteAssetUrls(new TextDecoder().decode(bytes))
				: bytes
		)
		download.headers.set("Cache-Control", "private, no-store")
		console.log(asset.type === 5 ? "Serving script" : "Serving model", id)
		return download
	}
	if (asset?.type === 3 || asset?.type === 4) {
		if (isPublishingAsset(id)) error(404, "Not Found")
		// Local versioned assets never fall through to the Open Cloud cache, even when their file is missing.
		const audio = asset.type === 3
		const pending = asset.visibility === "Pending"
		if (
			asset.visibility !== "Visible" &&
			(audio ||
				!pending ||
				!asset.fileVersion ||
				!(await meshRenderAllowed(id, asset.fileVersion, url)))
		)
			error(404, "Not Found")
		const bytes = await (audio ? readAudioFile(id) : readMeshFile(id))
		if (!bytes) error(404, "Not Found")
		const current = await assetFind(id)
		if (
			isPublishingAsset(id) ||
			current?.type !== asset.type ||
			current.fileVersion !== asset.fileVersion ||
			current.visibility !== asset.visibility
		)
			error(404, "Not Found")
		if (
			audio
				? !audioVersionMatches(bytes, current.fileVersion)
				: current.fileVersion &&
					!fileVersionMatches(bytes, current.fileVersion)
		)
			error(404, "Not Found")
		if (
			pending &&
			(!current.fileVersion ||
				!(await meshRenderAllowed(id, current.fileVersion, url)))
		)
			error(404, "Not Found")
		const download = response(bytes)
		download.headers.set("Cache-Control", "private, no-store")
		console.log(audio ? "Serving audio" : "Serving mesh", id)
		return download
	}

	if (!(await file.exists()) || !asset || asset.visibility === "Moderated")
		return

	// The asset is visible or pending
	// (allow pending assets to be shown through the api)
	const script = await substituteURLs(file)

	console.log("Serving user", id)
	return response(script)
}

async function loadPlaceAsset(
	id: number,
	event: RequestEvent
): Promise<Response | undefined> {
	const file = Bun.file(`../data/places/${id}`)
	if (!(await file.exists())) return

	await authorisePlaceDownload(id, event)
	const format = await readPlaceFileFormat(file)
	let download: Response
	if (format === "xml")
		download = response(rewriteAssetUrls(await file.text()))
	else {
		// Keep the content-based filename without buffering a potentially large binary place.
		const hash = createHash("md5")
		for await (const chunk of file.stream()) hash.update(chunk)
		download = new Response(file, { headers: headers(hash.digest("hex")) })
	}
	download.headers.set("Cache-Control", "private, no-store")
	console.log("Serving place", id)
	return download
}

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

async function loadOpenCloudAsset(
	f: typeof globalThis.fetch,
	id: number,
	address: string
) {
	const cachepath = `${cacheDirectory}/${id}`
	const file = Bun.file(cachepath)
	if (await file.exists()) {
		console.log("Serving cached Open Cloud", id)
		// Mark the cache entry as recently used so eviction keeps hot assets
		const now = new Date()
		utimes(cachepath, now, now).catch(() => {})
		return response(new Uint8Array(await file.arrayBuffer()))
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
		return response(script)
	} catch (e) {
		if (e instanceof TooLargeError) {
			console.error(`Open Cloud asset ${id} is too large`)
			error(413, "Asset is too large")
		}
		console.error(e)
		error(500, "Failed to fetch Open Cloud asset")
	}
}

export async function GET(event: RequestEvent): Promise<Response> {
	const { fetch: f, getClientAddress, url } = event
	const assetId = url.searchParams.get("id")
	if (!assetId || !intRegex.test(assetId)) error(400, "Invalid Request")

	// all asset ids are now numbered
	const id = Number(assetId)
	console.log("Requested asset", id)

	const file = Bun.file(`../data/assets/${id}`)
	const record =
		assetRegex.test(String(id)) || (await file.exists())
			? await assetFind(id)
			: undefined
	if (record && [3, 4, 5, 10].includes(record.type)) {
		const versioned = await loadUserAsset(id, url, file, record)
		if (versioned) return versioned
		error(404, "Not Found")
	}
	const place = await loadPlaceAsset(id, event)
	if (place) return place

	const privileged = await loadPrivilegedAsset(id)
	if (privileged) return privileged

	const asset = await loadUserAsset(id, url, file, record)
	if (asset) return asset
	// A Roblox asset with the same ID is unrelated, so it never stands in for a moderated or missing one.
	if (record) error(404, "Not Found")

	const cloud = await loadOpenCloudAsset(
		f,
		id,
		clientAddress(getClientAddress)
	)
	if (cloud) return cloud

	error(404, "Not Found")
}
