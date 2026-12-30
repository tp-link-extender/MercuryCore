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
import {
	assetThumbnailPath,
	placeThumbnailPath,
	removeAvatarFiles,
} from "#lib/server/images.ts"
import { readModelFile } from "#lib/server/modelDelivery.ts"
import { validateThumbnail } from "#lib/server/placeThumbnail.ts"
import { reviewBanner } from "#lib/server/profileBanner.ts"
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

const reviewSchema = type({
	id: idTest,
	// The token of the submission the reviewer was shown, or "none" when it has no token
	"token?": /^(?:[0-9a-z]{20}|none)$/,
})

async function getData(id: string, staleReview?: () => never) {
	const { locals } = getRequestEvent()
	const { user } = await authorise(locals, 3)

	const assetId = Number(id)
	if (!Number.isInteger(assetId)) error(400, m.admin_invalid_asset_id({ id }))

	const params = Object.freeze({
		asset: Record("asset", assetId),
		user: Record("user", user.id),
	})
	const asset = await assetFind(assetId)
	if (!asset) {
		if (staleReview) staleReview()
		error(404, m.admin_asset_not_found())
	}
	// Queue reviews can only update pending assets, as checked in the transaction.
	if (
		!staleReview &&
		asset.visibility !== "Pending" &&
		user.permissionLevel < reviewedLevel
	)
		error(403, m.admin_reviewed_moderators_only())

	return {
		assetName: asset.name,
		assetType: asset.type,
		assetVisibility: asset.visibility,
		fileVersion: asset.fileVersion,
		id: assetId,
		params,
		reviewToken: asset.reviewToken ?? "none",
	}
}

/** Whether the file of a pending asset is still intact, and can be decided on. */
async function reviewable(
	id: number,
	assetType: number,
	fileVersion: string | undefined,
	approve: boolean
): Promise<boolean> {
	if (isPublishingAsset(id)) return false
	if (assetType === typeToNumber.Script) {
		if (!fileVersion) return !approve
		return (await pendingScriptSource(id, fileVersion)) !== undefined
	}
	if (!approve) return true
	if (assetType === typeToNumber.Audio) {
		const bytes = await readAudioFile(id)
		return bytes !== undefined && audioVersionMatches(bytes, fileVersion)
	}
	if (assetType === typeToNumber.Model)
		return (
			(await readModelFile(id, "Pending", fileVersion ?? "legacy")) !==
			undefined
		)
	if (assetType !== typeToNumber.Mesh) return true

	if (!fileVersion) return false
	const preview = await readBoundedFile(
		assetThumbnailPath(id, fileVersion),
		20_000_000
	)
	const bytes = await readMeshFile(id)
	if (!preview || !bytes || !fileVersionMatches(bytes, fileVersion))
		return false
	try {
		await validateThumbnail(preview, 1024, 1024, "mesh")
		return true
	} catch {
		return false
	}
}

async function decideAsset(
	{ id, token }: typeof reviewSchema.infer,
	issues: Issues,
	approve: boolean
): Promise<void> {
	const stale = (): never => invalid(issues(m.asset_review_stale()))
	const {
		assetName,
		assetType,
		assetVisibility,
		id: assetId,
		fileVersion,
		params,
		reviewToken,
	} = await getData(id, token ? stale : undefined)
	const pending = assetVisibility === "Pending"
	if (pending ? token !== reviewToken : token) stale()
	if (
		pending &&
		(!(await reviewable(assetId, assetType, fileVersion, approve)) ||
			isPublishingAsset(assetId))
	)
		stale()
	// Script approval always requires source review, including for previously reviewed scripts.
	if (assetType === typeToNumber.Script && approve && !pending) stale()

	const reviewed = await setAssetVisibility({
		...params,
		assetType,
		expectedToken: token,
		note: `${approve ? "Approve" : "Moderate"} asset ${assetName} (id ${assetId})`,
		visibility: approve ? "Visible" : "Moderated",
	})
	if (!reviewed) stale()
	if (approve && assetType === typeToNumber.Model) {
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
			return issues(m.asset_review_stale())
		const bytes = await readMeshFile(assetId)
		if (
			!bytes ||
			!fileVersionMatches(bytes, fileVersion) ||
			isPublishingAsset(assetId)
		)
			return issues(m.asset_review_stale())
		queueMeshThumbnail(f, assetId, fileVersion)
		return
	}

	try {
		await requestRender(f, "Clothing", assetId)
	} catch (err) {
		console.error(err)
		error(500, m.admin_render_request_failed())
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
	const wearers = await purgeAsset({
		...params,
		imageAsset,
		note: `Purge asset ${assetName} (id ${assetId})`,
	})
	const { fetch: f } = getRequestEvent()
	// Limit concurrent submissions when a popular item is removed.
	for (let i = 0; i < wearers.length; i += 4)
		await Promise.all(
			wearers
				.slice(i, i + 4)
				.map(async ({ account, username, version }) => {
					await removeAvatarFiles(account, version)
					if (version) await removeAvatarFiles(account)
					try {
						await requestRender(f, "Avatar", account, username)
					} catch (err) {
						console.error(
							"Failed to queue avatar after asset purge",
							account,
							err
						)
					}
				})
		)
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

export const reviewProfileBanner = form(
	type({
		decision: "'approve' | 'deny'",
		id: "string.uuid",
		owner: "1 <= string <= 128",
	}),
	async ({ id, owner, decision }, issues) => {
		const { user } = await authorise(getRequestEvent().locals, 3)
		if (!(await reviewBanner(owner, id, decision === "approve", user.id)))
			invalid(issues(m.profile_banner_stale()))
	}
)
