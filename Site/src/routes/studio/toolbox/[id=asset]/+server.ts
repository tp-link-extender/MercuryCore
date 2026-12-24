import { error } from "@sveltejs/kit"
import { libraryTabTypes } from "#lib/assetTypes.ts"
import { assetRegex } from "#lib/paramTests.ts"
import { assetFileVersion } from "#lib/server/assetDelivery.ts"
import config from "#lib/server/config.ts"
import { assetForSale, assetIconOf } from "#lib/server/db/catalog.ts"
import { assetOwner } from "#lib/server/economy.ts"
import { readModelFile } from "#lib/server/modelDelivery.ts"
import { validateModelUpload } from "#lib/server/modelUpload.ts"
import { numericUserId } from "#lib/server/numericUserId.ts"
import { packageItemIds } from "#lib/server/packageItems.ts"
import { readPlaceFileFormat } from "#lib/server/placeFile.ts"
import { purchaseAsset } from "#lib/server/purchaseAsset.ts"
import { ratelimitKey } from "#lib/server/ratelimit.ts"
import {
	readScriptFile,
	scriptDeliveryAllowed,
} from "#lib/server/scriptDelivery.ts"
import { decodeScriptSource } from "#lib/server/scriptUpload.ts"
import { isPublishingAsset } from "#lib/server/stagedAssetFile.ts"
import { substituteRobloxAssetUrls } from "#lib/server/xmlTemplate.ts"
import { studioVersion } from "../../publish/upload.ts"
import { isFreeListing } from "../browse.ts"
import { instanceResponse, issueDownload } from "../downloads.server.ts"
import { toolboxInstance } from "../instances.ts"
import { legacyModel } from "../legacyModel.server.ts"
import { toolboxIds } from "../ownership.server.ts"
import type { RequestEvent } from "./$types"

const types = Object.values(libraryTabTypes)
const pending = new Set<string>()

function account({ locals, url, request }: RequestEvent): SessionUser {
	const { user, session, moderated } = locals
	if (
		!user ||
		!session ||
		moderated ||
		(studioVersion(request) === "2013" &&
			request.headers.get("x-mercury-studio-version") !== "2013") ||
		url.searchParams.get("account") !== String(numericUserId(user.id))
	)
		error(403)
	return user
}

async function instanceData(
	id: number,
	asset: Awaited<ReturnType<typeof assetIconOf>>
): Promise<Uint8Array<ArrayBuffer>> {
	if (
		asset?.visibility !== "Visible" ||
		!types.includes(asset.type) ||
		isPublishingAsset(id)
	)
		error(404)
	const encode = (xml: string): Uint8Array<ArrayBuffer> =>
		new TextEncoder().encode(xml)
	const media = (assetId: number): string =>
		`http://${config.DomainInsecure}/asset?id=${assetId}`
	switch (asset.type) {
		case 10: {
			const bytes = await readModelFile(
				id,
				"Visible",
				asset.fileVersion ?? "legacy"
			)
			// Versioned models were checked when they were uploaded, and the check can occupy the Site for half a second
			if (
				!bytes ||
				(!asset.fileVersion && !validateModelUpload(bytes.buffer))
			)
				error(422)
			return (await readPlaceFileFormat(new Blob([bytes]))) === "xml"
				? encode(
						substituteRobloxAssetUrls(
							new TextDecoder().decode(bytes),
							`${config.Domain}/asset`
						)
					)
				: bytes
		}
		case 5: {
			const bytes = await readScriptFile(id, asset.fileVersion == null)
			const current = await assetIconOf(id)
			if (
				!bytes ||
				isPublishingAsset(id) ||
				current?.fileVersion !== asset.fileVersion ||
				!scriptDeliveryAllowed(current, bytes)
			)
				error(404)
			const source = decodeScriptSource(bytes.buffer)
			if (!source) error(422)
			return encode(toolboxInstance("Script", asset.name, source))
		}
		case 13:
			if (!assetRegex.test(String(asset.imageAssetId))) error(422)
			return encode(
				toolboxInstance("Decal", asset.name, media(asset.imageAssetId))
			)
		case 4:
			return encode(toolboxInstance("Mesh", asset.name, media(id)))
		case 3:
			return encode(toolboxInstance("Sound", asset.name, media(id)))
		default:
			error(404)
	}
}

async function checkInsertion(
	f: typeof fetch,
	userId: string,
	id: number
): Promise<void> {
	if ((await toolboxIds(f, userId, false)).has(id)) return
	const listing = await assetForSale(id)
	if (listing?.visibility !== "Visible" || !types.includes(listing.type))
		error(403)
	if (isFreeListing(listing) && !(await packageItemIds(f)).includes(id))
		return

	// Follow only this source's package chain to check the creator's access.
	const owner = await assetOwner(f, id, listing.type)
	if (!owner.ok) error(503)
	if (owner.value?.id !== userId) error(403)
}

export async function GET(event: RequestEvent): Promise<Response> {
	const user = account(event)
	if (ratelimitKey("toolboxInsert", user.id, 60, 90)) error(429)
	const id = Number(event.params.id)
	await checkInsertion(event.fetch, user.id, id)
	const asset = await assetIconOf(id)
	const data = await instanceData(id, asset)
	if (studioVersion(event.request) === "2016") return instanceResponse(data)
	const headers = { "cache-control": "private, no-store" }
	const decision = event.url.searchParams.get("scripts")
	const version = event.url.searchParams.get("modelVersion")
	if (decision !== null || version !== null) {
		if (decision !== "enable" && decision !== "disable") error(400)
		if (asset?.type !== 10 || version !== assetFileVersion(data)) error(409)
	}

	let snapshot = data
	if (asset?.type === 10) {
		let model: ReturnType<typeof legacyModel>
		try {
			model = legacyModel(data, decision === "enable")
		} catch {
			error(422)
		}
		// The confirmation can stay open indefinitely. Only grant a download after the user answers for this exact model.
		if (model.scripts && decision === null)
			return Response.json(
				{ modelVersion: assetFileVersion(data), scripts: true },
				{ headers }
			)
		snapshot = model.data
	}

	const downloadTicket = issueDownload(user.id, snapshot)
	if (!downloadTicket) error(503)
	return Response.json({ downloadTicket, scripts: false }, { headers })
}

export async function POST(event: RequestEvent): Promise<Response> {
	const user = account(event)
	const { request, url, fetch: f } = event
	if (request.headers.get("origin") !== url.origin) error(403)
	if (
		request.headers.get("content-type") !==
		"application/x-www-form-urlencoded"
	)
		error(415)
	const length = Number(request.headers.get("content-length"))
	if (!Number.isInteger(length) || length < 7 || length > 22) error(400)
	if (ratelimitKey("toolboxPurchase", user.id, 60, 20)) error(429)
	const match = /^price=(0|[1-9]\d{0,15})$/.exec(await request.text())
	if (!match) error(400)
	const id = Number(event.params.id)
	const key = `${user.id}:${id}`
	if (pending.has(key)) error(409)
	pending.add(key)
	try {
		if ((await packageItemIds(f)).includes(id)) error(404)
		if (!(await toolboxIds(f, user.id, false)).has(id)) {
			const result = await purchaseAsset(
				f,
				user,
				id,
				match[1],
				crypto.randomUUID(),
				types
			)
			if (result === "changed") error(409)
			if (result === "rejected") error(422)
			if (result === "unknown") error(503)
		}
		return new Response(null, {
			headers: { "cache-control": "private, no-store" },
			status: 204,
		})
	} finally {
		pending.delete(key)
	}
}
