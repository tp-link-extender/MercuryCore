import { createHash } from "node:crypto"
import { error } from "@sveltejs/kit"
import { assetRegex, idRegex, intRegex } from "#lib/paramTests.ts"
import { fileVersionMatches, readMeshFile } from "#lib/server/assetDelivery.ts"
import {
	canInsertAsset,
	isInsertionRequest,
	requestedAssetId,
} from "#lib/server/assetInsertion.ts"
import {
	assetHeaders,
	assetResponse,
	rewriteAssetUrls,
	substituteURLs,
} from "#lib/server/assetResponse.ts"
import {
	audioVersionMatches,
	readAudioFile,
} from "#lib/server/audioDelivery.ts"
import constantTimeEqual from "#lib/server/constantTimeEqual.ts"
import { type AssetFind, assetFind } from "#lib/server/db/catalog.ts"
import { placeAccess } from "#lib/server/db/places.ts"
import { assetRenderDownloadHash } from "#lib/server/db/renders.ts"
import { studioInsertUser } from "#lib/server/db/sessions.ts"
import { readModelFile } from "#lib/server/modelDelivery.ts"
import { loadOpenCloudAsset } from "#lib/server/openCloudAsset.ts"
import { authorisePlaceDownload } from "#lib/server/placeDownload.ts"
import { readPlaceFileFormat } from "#lib/server/placeFile.ts"
import { clientAddress } from "#lib/server/ratelimit.ts"
import {
	readScriptFile,
	scriptDeliveryAllowed,
} from "#lib/server/scriptDelivery.ts"
import { isPublishingAsset } from "#lib/server/stagedAssetFile.ts"
import { studioInsertSession } from "#lib/server/studioInsertion.ts"
import { hashToken } from "#lib/server/token.ts"
import { ORBITER_KEY } from "$app/env/private"
import type { RequestEvent } from "./$types"

async function loadPrivilegedAsset(id: number) {
	const file = Bun.file(`../data/server/assets/${id}`)
	if (!(await file.exists())) return

	// Privileged assets don't need their URLs substituted

	console.log("Serving privileged", id)
	return assetResponse(new Uint8Array(await file.arrayBuffer()))
}

async function assetRenderAllowed(
	id: number,
	asset: AssetFind,
	url: URL
): Promise<boolean> {
	const render = url.searchParams.get("render")
	const ticket = url.searchParams.get("downloadTicket")
	return Boolean(
		render &&
			idRegex.test(render) &&
			ticket &&
			constantTimeEqual(
				hashToken(ticket),
				await assetRenderDownloadHash(
					render,
					id,
					asset.type === 10 ? "Model" : "Mesh",
					asset.fileVersion
				)
			)
	)
}

/** Loads a script or model. */
async function loadCodeAsset(id: number, asset: AssetFind): Promise<Response> {
	if (asset.visibility !== "Visible" || isPublishingAsset(id))
		error(404, "Not Found")
	const bytes =
		asset.type === 5
			? await readScriptFile(id, asset.fileVersion == null)
			: await readModelFile(id, "Visible", asset.fileVersion ?? "legacy")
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
	const download = await assetResponse(
		asset.type === 10 &&
			(await readPlaceFileFormat(new Blob([bytes]))) === "xml"
			? rewriteAssetUrls(new TextDecoder().decode(bytes))
			: bytes
	)
	download.headers.set("Cache-Control", "private, no-store")
	console.log(asset.type === 5 ? "Serving script" : "Serving model", id)
	return download
}

/** Loads an audio file or mesh. */
async function loadMediaAsset(
	id: number,
	url: URL,
	asset: AssetFind
): Promise<Response> {
	if (isPublishingAsset(id)) error(404, "Not Found")
	// Local versioned assets never fall through to the Open Cloud cache, even when their file is missing.
	const audio = asset.type === 3
	const pending = asset.visibility === "Pending"
	if (
		asset.visibility !== "Visible" &&
		(audio ||
			!pending ||
			!asset.fileVersion ||
			!(await assetRenderAllowed(id, asset, url)))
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
		(!current.fileVersion || !(await assetRenderAllowed(id, current, url)))
	)
		error(404, "Not Found")
	const download = await assetResponse(bytes)
	download.headers.set("Cache-Control", "private, no-store")
	console.log(audio ? "Serving audio" : "Serving mesh", id)
	return download
}

async function loadUserAsset(
	id: number,
	file: Bun.BunFile,
	asset: AssetFind | undefined
): Promise<Response | undefined> {
	if (!(await file.exists()) || !asset || asset.visibility === "Moderated")
		return

	// The asset is visible or pending
	// (allow pending assets to be shown through the api)
	const script = await substituteURLs(file)

	console.log("Serving user", id)
	return assetResponse(script)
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
		download = await assetResponse(rewriteAssetUrls(await file.text()))
	else {
		// Keep the content-based filename without buffering a potentially large binary place.
		const hash = createHash("md5")
		for await (const chunk of file.stream()) hash.update(chunk)
		download = new Response(file, {
			headers: assetHeaders(hash.digest("hex")),
		})
	}
	download.headers.set("Cache-Control", "private, no-store")
	console.log("Serving place", id)
	return download
}

export async function GET(event: RequestEvent): Promise<Response> {
	const { fetch: f, getClientAddress, url } = event
	const assetId = requestedAssetId(url.searchParams)
	if (!assetId || !intRegex.test(assetId)) error(400, "Invalid Request")

	// all asset ids are now numbered
	const id = Number(assetId)
	console.log("Requested asset", id)

	const file = Bun.file(`../data/assets/${id}`)
	const record =
		assetRegex.test(String(id)) || (await file.exists())
			? await assetFind(id)
			: undefined
	// Models and scripts can also be requested directly, without the InsertService URL.
	if (record && isInsertionRequest(record.type, url.searchParams)) {
		if (record.visibility !== "Visible") error(404, "Not Found")
		const rendering =
			record.type === 10 && (await assetRenderAllowed(id, record, url))
		if (
			!rendering &&
			!(await canInsertAsset(
				f,
				id,
				record,
				url.searchParams,
				event.locals.moderated ? undefined : event.locals.user?.id,
				async place => (await placeAccess(place))?.runtimeTicket,
				async proof => {
					if (event.locals.moderated) return
					const sessionId = studioInsertSession(
						id,
						proof,
						ORBITER_KEY
					)
					if (sessionId) return studioInsertUser(sessionId)
				}
			))
		)
			error(403, "Forbidden")
	}
	if (record?.type === 5 || record?.type === 10)
		return loadCodeAsset(id, record)
	if (record?.type === 3 || record?.type === 4)
		return loadMediaAsset(id, url, record)
	const place = await loadPlaceAsset(id, event)
	if (place) return place

	const privileged = await loadPrivilegedAsset(id)
	if (privileged) return privileged

	const asset = await loadUserAsset(id, file, record)
	if (asset) {
		if (url.searchParams.has("insert"))
			asset.headers.set("Cache-Control", "private, no-store")
		return asset
	}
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
