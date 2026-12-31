import fs from "node:fs"
import { error, invalid } from "@sveltejs/kit"
import { type } from "arktype"
import { editLimited, type LimitedListing } from "economy/api"
import { LimitedSource } from "economy/types"
import { assetPriceSchema } from "#lib/assetPrice.ts"
import { modelFileTypes } from "#lib/assetUpload.ts"
import { saleDeadline, saleVersion } from "#lib/limited.ts"
import { m } from "#lib/paraglide/messages.js"
import { autoApproveAssets } from "#lib/permissionLevels.ts"
import { renderTypeOf } from "#lib/renderTypes.ts"
import {
	type AssetCheck,
	recordReupload,
	reuploadSaved,
	stageSale,
	updateAsset,
} from "#lib/server/db/catalog.ts"
import { limitedSale } from "#lib/server/economy.ts"
import { isImage, isMesh, isRobloxModel } from "#lib/server/fileType.ts"
import filter from "#lib/server/filter.ts"
import { formFile } from "#lib/server/formFile.ts"
import { itemImages } from "#lib/server/imageAsset.ts"
import { assetThumbnailPath } from "#lib/server/images.ts"
import { finishLimitedEdit } from "#lib/server/limitedSettings.ts"
import { editableAsset } from "#lib/server/ownership.ts"
import { ratelimitRemote } from "#lib/server/ratelimit.ts"
import requestRender from "#lib/server/requestRender.ts"
import { Record } from "#lib/server/surreal.ts"
import {
	isVersionedUploadType,
	prepareVersionedUpload,
	replaceVersionedUpload,
	uploadSizeProblem,
	versionedReuploadChanged,
	versionedUploadFailed,
} from "#lib/server/versionedAssetUpload.ts"
import { assetNameTest } from "#lib/typeTests.ts"
import type { ClientForm } from "#lib/validate.ts"
import { form, getRequestEvent } from "$app/server"

const schema = type({
	"description?": "0 <= string <= 1000",
	"forSale?": "boolean",
	id: "string",
	name: assetNameTest,
	price: assetPriceSchema,
	"revision?": "string",
})

const saleSchema = type({
	"add?": "number.integer | undefined",
	"deadline?": "string",
	id: "string",
	revision: "string",
})

async function currentSale(
	id: number,
	revision: string
): Promise<LimitedListing> {
	const sale = await limitedSale(getRequestEvent().fetch, id)
	if (!sale || saleVersion(sale) !== revision) invalid(m.limited_failed())
	return sale
}

export const saleForm: ClientForm<typeof saleSchema.infer> = form(
	saleSchema,
	async ({ id, revision, add = 0, deadline }, issues) => {
		const { assetId } = await editableAsset(id, "sale")
		const end = saleDeadline(deadline)
		if (end == null || add < 0 || !Number.isSafeInteger(add))
			invalid(issues(m.limited_invalid()))
		// Restocking a closed sale must not reopen it and cancel resale listings.
		const sale = await currentSale(assetId, revision)
		const saved = await editLimited(
			getRequestEvent().fetch,
			new LimitedSource(assetId),
			add,
			sale.Available,
			end,
			sale.Revision,
			sale.Available,
			crypto.randomUUID()
		)
		if (saved !== "done") invalid(issues(m.limited_failed()))
		return { success: m.asset_updated() }
	}
)

const reuploadSchema = type({
	asset: formFile,
	id: "string",
})

/** Checks that a reuploaded file is the right kind for the asset's type. Returns why it isn't, or nothing if it is. */
async function reuploadProblem(
	asset: AssetCheck,
	file: File,
	buf: ArrayBuffer,
	permissionLevel: number
): Promise<string | undefined> {
	// items with textures (t-shirts, clothing, decals, faces) and images themselves must be actual images
	if (asset.imageAssetId || asset.type === 1)
		return (await isImage(file)) ? undefined : m.asset_file_not_image()
	// natively rich formats: only accept files whose magic bytes match the asset type
	if (modelFileTypes.has(asset.type))
		return isRobloxModel(buf) || isMesh(buf)
			? undefined
			: m.asset_file_not_model()
	// Other types (such as Lua or plugins) have no format to check, so only staff can replace them
	if (permissionLevel < 3) return m.asset_reupload_staff_only()
}

export const settingsForm: ClientForm<typeof schema.infer> = form(
	schema,
	async ({ id, description, forSale, name, price, revision }, issues) => {
		const {
			asset,
			assetId,
			user,
			canEdit,
			canManageSale,
			limited,
			inPackage,
		} = await editableAsset(id, "details")
		if (
			!canManageSale &&
			(revision != null || (limited && forSale != null))
		)
			error(403, m.asset_edit_forbidden())

		// A texture is reviewed as part of its item and is not in the review queue itself, so editing it directly would leave it Pending for good
		if (asset.type === 1 && user.permissionLevel < 3)
			invalid(issues(m.catalog_settings_texture()))

		if (forSale && inPackage)
			invalid(issues.forSale(m.catalog_package_item_for_sale()))

		const sale = canManageSale
			? await currentSale(assetId, revision ?? "")
			: undefined
		if (sale && forSale && !sale.Remaining)
			invalid(issues.forSale(m.limited_no_stock()))
		const enabled = Boolean(forSale)
		const review = !autoApproveAssets(user.permissionLevel)
		const fields = {
			description: filter(description || ""),
			name: filter(name),
			price,
		}
		if (sale && sale.Available !== enabled) {
			const editId = crypto.randomUUID()
			const deadline = sale.Deadline > Date.now() ? sale.Deadline : 0
			const { fetch: f } = getRequestEvent()
			if (canEdit) {
				const edit = {
					...fields,
					deadline,
					editId,
					enabled,
					revision: sale.Revision,
				}
				if (!(await stageSale(assetId, edit)))
					invalid(issues(m.limited_failed()))
				const outcome = await finishLimitedEdit(f, assetId, edit)
				if (outcome === "unknown")
					invalid(issues(m.limited_save_pending()))
				if (outcome === "rejected") invalid(issues(m.limited_failed()))
			} else {
				const outcome = await editLimited(
					f,
					new LimitedSource(assetId),
					0,
					enabled,
					deadline,
					sale.Revision,
					sale.Available,
					editId
				)
				if (outcome !== "done") invalid(issues(m.limited_failed()))
			}
			return { success: m.asset_updated() }
		}

		const changed =
			canEdit &&
			(await updateAsset({
				asset: Record("asset", assetId),
				...fields,
				forSale: limited ? null : enabled,
				review,
			}))
		if (changed === "conflict") invalid(issues(m.limited_save_pending()))

		return {
			success:
				changed && review
					? m.asset_updated_pending()
					: m.asset_updated(),
		}
	}
)

export const reuploadForm: ClientForm<typeof reuploadSchema.infer> = form(
	reuploadSchema,
	async ({ asset: file, id }, issues) => {
		const { fetch: f, getClientAddress } = getRequestEvent()

		if (file.size === 0) invalid(issues.asset(m.catalog_upload_required()))
		const { asset, assetId, user } = await editableAsset(id, "file")
		const sizeProblem = uploadSizeProblem(asset.type, file.size)
		if (sizeProblem) invalid(issues.asset(sizeProblem))

		// packages are collections of assets and don't have a file of their own to replace
		if (asset.type === 32)
			invalid(issues.asset(m.asset_package_reupload_forbidden()))

		// A texture is not in the review queue, so it can only be replaced through its item, which is
		if (asset.type === 1 && user.permissionLevel < 3)
			invalid(issues.asset(m.catalog_reupload_texture()))

		// a moderated asset can't be taken out of moderation by its owner reuploading it
		const allowModerated = user.permissionLevel >= 4
		if (asset.visibility === "Moderated" && !allowModerated)
			invalid(issues.asset(m.catalog_reupload_moderated()))

		// limited before reading and validating the file, so invalid-image spam still counts
		if (user.permissionLevel < 3) {
			const limit = ratelimitRemote(
				issues,
				"assetReupload",
				getClientAddress,
				30
			)
			if (limit) invalid(limit)
		}

		let buf: ArrayBuffer
		try {
			buf = await file.arrayBuffer()
		} catch (err) {
			console.error(err)
			invalid(issues.asset(m.catalog_upload_failed()))
		}

		const autoApprove = autoApproveAssets(user.permissionLevel)
		const upload = {
			asset: Record("asset", assetId),
			note: `Reupload asset ${asset.name} (id ${assetId})`,
			user: Record("user", user.id),
		}
		const assetType = asset.type
		if (isVersionedUploadType(assetType)) {
			const prepared = await prepareVersionedUpload(assetType, file, buf)
			if (!prepared.ok) invalid(issues.asset(prepared.problem))
			const visibility = autoApprove ? "Visible" : "Pending"
			let replaced: boolean
			try {
				replaced = await replaceVersionedUpload(
					f,
					assetId,
					asset,
					assetType,
					prepared.bytes,
					upload,
					visibility
				)
			} catch (err) {
				console.error("Asset reupload failed", err)
				invalid(issues.asset(versionedUploadFailed(assetType)))
			}
			if (!replaced)
				invalid(issues.asset(versionedReuploadChanged(assetType)))
			return {
				success: autoApprove
					? m.catalog_reupload_approved()
					: m.catalog_reupload_submitted(),
			}
		}

		const problem = await reuploadProblem(
			asset,
			file,
			buf,
			user.permissionLevel
		)
		if (problem) invalid(issues.asset(problem))

		// Encoded first, as a broken image must not send the item back to review
		let images: Awaited<ReturnType<typeof itemImages>>
		try {
			images = await itemImages(assetType, file, buf)
		} catch (err) {
			console.error(err)
			invalid(issues.asset(m.catalog_upload_failed()))
		}

		// Hide unreviewed content before replacing files at their live paths.
		if (
			!autoApprove &&
			!(await recordReupload({
				...upload,
				allowModerated,
				visibility: "Pending",
			}))
		)
			invalid(issues.asset(m.catalog_reupload_moderated()))

		// Staff uploads (hats, gear, models etc.) are raw files with no linked image asset
		const jobs = images
			? [images.texture(asset.imageAssetId ?? assetId)]
			: [Bun.write(`../data/assets/${assetId}`, buf)]
		if (images?.thumb) jobs.push(images.thumb(assetId))
		let saved = true
		for (const job of await Promise.allSettled(jobs)) {
			if (job.status === "fulfilled") continue
			console.error("Failed to save reuploaded file", job.reason)
			saved = false
		}

		// A failed save can still have replaced one of the files
		const renderType = renderTypeOf(assetType, false)
		await reuploadSaved(upload.asset, !autoApprove, renderType)
		if (!saved) invalid(issues.asset(m.catalog_upload_failed()))

		// A failed replacement must never approve the previous file.
		if (
			autoApprove &&
			!(await recordReupload({
				...upload,
				allowModerated,
				visibility: "Visible",
			}))
		)
			invalid(issues.asset(m.catalog_reupload_moderated()))

		if (renderType)
			try {
				// The previous image must not stand in for the new one while it renders, or if that fails
				await fs.promises.rm(assetThumbnailPath(assetId), {
					force: true,
				})
				await requestRender(
					f,
					renderType,
					assetId,
					assetId,
					autoApprove
				)
			} catch (e) {
				console.error("Reupload render failed", e)
				if (autoApprove)
					invalid(issues(m.asset_reupload_render_failed()))
			}

		return {
			success: autoApprove
				? m.catalog_reupload_approved()
				: m.catalog_reupload_submitted(),
		}
	}
)
