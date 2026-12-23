import fs from "node:fs/promises"
import { error, invalid } from "@sveltejs/kit"
import { type } from "arktype"
import { typeToNumber } from "#lib/assetTypes.ts"
import { m } from "#lib/paraglide/messages.js"
import {
	fileVersionMatches,
	readBoundedFile,
	readMeshFile,
} from "#lib/server/assetDelivery.ts"
import {
	audioVersionMatches,
	readAudioFile,
} from "#lib/server/audioDelivery.ts"
import { authorise } from "#lib/server/auth.ts"
import {
	assetFind,
	imageAssetIdOf,
	purgeAsset,
	setAssetVisibility,
} from "#lib/server/db/catalog.ts"
import { reviewThumbnail } from "#lib/server/db/places.ts"
import { assetThumbnailPath, placeThumbnailPath } from "#lib/server/images.ts"
import { readModelFile } from "#lib/server/modelDelivery.ts"
import { validateThumbnail } from "#lib/server/placeThumbnail.ts"
import { ratelimitRemote } from "#lib/server/ratelimit.ts"
import requestRender, { queueMeshThumbnail } from "#lib/server/requestRender.ts"
import { isPublishingAsset } from "#lib/server/stagedAssetFile.ts"
import { Record } from "#lib/server/surreal.ts"
import { idTest } from "#lib/typeTests.ts"
import type { Issues } from "#lib/validate.ts"
import { form, getRequestEvent } from "$app/server"
import { pendingScriptSource } from "./pendingScript.server.ts"
import { pendingThumbnailFile } from "./pendingThumbnail.server.ts"

// Catalog Managers (level 3) review the pending queue. Acting on an asset that's already been reviewed, such as making a moderated asset visible again or purging a visible one, needs a Moderator (level 4).
const reviewedLevel = 4

const schema = type({
	id: idTest,
})

const reviewKindNames = ["audio", "mesh", "script", "model"] as const

const reviewSchema = type({
	id: idTest,
	"kind?": type.enumerated(...reviewKindNames),
	"version?": /^(?:[a-f0-9]{64}|legacy)$/,
})

async function getData(id: string, staleReview?: () => never) {
	const { locals } = getRequestEvent()
	const { user } = await authorise(locals, 3)

	const assetId = Number(id)
	if (!Number.isInteger(assetId)) error(400, `Invalid asset ID: ${id}`)

	const params = Object.freeze({
		asset: Record("asset", assetId),
		user: Record("user", user.id),
	})
	const asset = await assetFind(assetId)
	if (!asset) {
		if (staleReview) staleReview()
		error(404, "Asset not found")
	}
	// Versioned reviews can only update pending assets, as checked in the transaction.
	if (
		!staleReview &&
		asset.visibility !== "Pending" &&
		user.permissionLevel < reviewedLevel
	)
		error(
			403,
			"Only moderators can act on assets that have already been reviewed"
		)

	return {
		assetName: asset.name,
		assetType: asset.type,
		assetVisibility: asset.visibility,
		fileVersion: asset.fileVersion,
		id: assetId,
		params,
	}
}

const reviewKinds = Object.freeze({
	audio: typeToNumber.Audio,
	mesh: typeToNumber.Mesh,
	model: typeToNumber.Model,
	script: typeToNumber.Script,
})

const staleMessages = Object.freeze({
	audio: m.audio_review_stale,
	mesh: m.mesh_review_stale,
	model: m.model_review_stale,
	script: m.script_review_stale,
})

async function decideAsset(
	{ id, kind, version }: typeof reviewSchema.infer,
	issues: Issues,
	approve: boolean
): Promise<void> {
	const stale = (reviewKind?: keyof typeof reviewKinds): never =>
		invalid(issues(staleMessages[reviewKind ?? "audio"]()))
	const {
		assetName,
		assetType,
		assetVisibility,
		id: assetId,
		fileVersion,
		params,
	} = await getData(id, version && kind ? () => stale(kind) : undefined)
	const assetKind = reviewKindNames.find(
		key => reviewKinds[key] === assetType
	)
	if (
		(kind || version) &&
		(!kind ||
			!version ||
			reviewKinds[kind] !== assetType ||
			assetVisibility !== "Pending")
	)
		stale(kind ?? assetKind)
	if (assetKind && assetVisibility === "Pending") {
		if (
			!version ||
			!kind ||
			(fileVersion ?? "legacy") !== version ||
			isPublishingAsset(assetId)
		)
			return stale(assetKind)
		if (
			assetType === 5 &&
			(approve || version !== "legacy") &&
			(await pendingScriptSource(assetId, version)) === undefined
		)
			stale(assetKind)
		if (assetType === 3 && approve) {
			const bytes = await readAudioFile(assetId)
			if (!bytes || !audioVersionMatches(bytes, fileVersion, version))
				stale(assetKind)
		}
		if (assetType === 4 && approve) {
			const preview = await readBoundedFile(
				assetThumbnailPath(assetId, version),
				20_000_000
			)
			const bytes = await readMeshFile(assetId)
			if (!preview || !bytes || !fileVersionMatches(bytes, version))
				return stale(assetKind)
			try {
				await validateThumbnail(preview, 1024, 1024, "mesh")
			} catch {
				stale(assetKind)
			}
		}
		if (
			assetType === 10 &&
			approve &&
			!(await readModelFile(assetId, "Pending", version))
		)
			stale(assetKind)
		if (isPublishingAsset(assetId)) stale(assetKind)
	}
	// Script approval always requires source review, including for previously reviewed scripts.
	if (assetType === 5 && approve && assetVisibility !== "Pending")
		stale("script")
	const reviewed = await setAssetVisibility({
		...params,
		assetType,
		expectedVersion: version,
		note: `${approve ? "Approve" : "Moderate"} asset ${assetName} (id ${assetId})`,
		visibility: approve ? "Visible" : "Moderated",
	})
	if (!reviewed && (assetKind || version)) stale(assetKind)
	if (reviewed && approve && assetType === 10) {
		const { fetch: f } = getRequestEvent()
		await requestRender(f, "Model", assetId).catch(err =>
			console.error("Failed to queue approved model render", assetId, err)
		)
	}
}

export const approveForm = form(reviewSchema, (data, issues) =>
	decideAsset(data, issues, true)
)

export const denyForm = form(reviewSchema, (data, issues) =>
	decideAsset(data, issues, false)
)

export const rerenderForm = form(schema, async ({ id }, issues) => {
	const { fetch: f, getClientAddress } = getRequestEvent()
	const { assetType, id: assetId, fileVersion } = await getData(id)

	// only shirts and pants have an RCC clothing render.
	// t-shirts, decals and faces have their thumbnails written directly at creation, so rendering them as clothing would overwrite the wrong image
	if (![4, 11, 12].includes(assetType))
		return issues(m.mesh_rerender_unsupported())

	const limit = ratelimitRemote(issues, "rerender", getClientAddress, 10)
	if (limit) return limit

	if (assetType === 4) {
		if (!fileVersion || isPublishingAsset(assetId))
			return issues(m.mesh_review_stale())
		const bytes = await readMeshFile(assetId)
		if (
			!bytes ||
			!fileVersionMatches(bytes, fileVersion) ||
			isPublishingAsset(assetId)
		)
			return issues(m.mesh_review_stale())
		queueMeshThumbnail(f, assetId, fileVersion)
		return
	}

	try {
		await requestRender(f, "Clothing", assetId)
	} catch (err) {
		console.error(err)
		error(500, "Failed to request render")
	}
})

export const purgeForm = form(schema, async ({ id }) => {
	// Nuclear option
	const { assetName, assetType, id: assetId, params } = await getData(id)
	const iaid = await imageAssetIdOf(assetId)

	// staff-created assets have no linked image asset, which leaves iaid undefined and would make an invalid record id.
	// 0 is never a real asset id, so deleting it does nothing
	const imageAsset = Record("asset", iaid ?? 0)

	// The records go first, so a missing file can't fail the purge after the asset is already gone
	await purgeAsset({
		...params,
		imageAsset,
		note: `Purge asset ${assetName} (id ${assetId})`,
	})
	const paths = [`../data/assets/${assetId}`, `../data/thumbnails/${assetId}`]
	if (iaid !== undefined) paths.push(`../data/assets/${iaid}`)
	if ([4, 10].includes(assetType)) {
		const names = await fs
			.readdir("../data/thumbnails")
			.catch((err: unknown) => {
				if (
					typeof err !== "object" ||
					!err ||
					!("code" in err) ||
					err.code !== "ENOENT"
				)
					throw err
				return []
			})
		const versionPattern = new RegExp(`^${assetId}-[a-f0-9]{64}$`)
		for (const name of names)
			if (versionPattern.test(name))
				paths.push(`../data/thumbnails/${name}`)
	}
	await Promise.all(paths.map(path => fs.rm(path, { force: true })))
})

// Bind the decision to the version the reviewer saw, even if a new upload has replaced it.
const thumbnailSchema = type({ id: "string.uuid", placeId: idTest })

async function decideThumbnail(
	{ id: version, placeId }: typeof thumbnailSchema.infer,
	issues: Issues,
	approve: boolean
): Promise<void> {
	const { user } = await authorise(getRequestEvent().locals, 3)
	const id = Number(placeId)
	if (!Number.isSafeInteger(id))
		invalid(issues(m.place_thumbnail_review_stale()))
	if (approve) {
		const file = await pendingThumbnailFile(id, version)
		if (!file) invalid(issues(m.place_thumbnail_review_stale()))
		try {
			await validateThumbnail(await file.bytes())
		} catch {
			invalid(issues(m.place_thumbnail_review_unavailable()))
		}
	}

	// The upload may have changed while the file was being read.
	if (!(await reviewThumbnail(id, version, approve, user.id)))
		invalid(issues(m.place_thumbnail_review_stale()))
	if (!approve)
		await fs
			.rm(placeThumbnailPath(id, version), { force: true })
			.catch(err =>
				console.error("Failed to remove denied thumbnail", id, err)
			)
}

export const approveThumbnail = form(thumbnailSchema, (data, issues) =>
	decideThumbnail(data, issues, true)
)
export const denyThumbnail = form(thumbnailSchema, (data, issues) =>
	decideThumbnail(data, issues, false)
)
