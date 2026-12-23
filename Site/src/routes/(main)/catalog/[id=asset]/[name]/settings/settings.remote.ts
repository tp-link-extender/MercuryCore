import fs from "node:fs"
import { error } from "@sveltejs/kit"
import { type } from "arktype"
import { m } from "#lib/paraglide/messages.js"
import { autoApproveAssets } from "#lib/permissionLevels.ts"
import {
	type AssetCheck,
	recordReupload,
	reuploadSaved,
	updateAsset,
} from "#lib/server/db/catalog.ts"
import { assetListing, economyConnFailed } from "#lib/server/economy.ts"
import { isImage, isMesh, isRobloxModel } from "#lib/server/fileType.ts"
import filter from "#lib/server/filter.ts"
import { formFile } from "#lib/server/formFile.ts"
import {
	clothingAsset,
	imageAsset,
	thumbnail,
	tShirt,
	tShirtThumbnail,
} from "#lib/server/imageAsset.ts"
import { assetThumbnailPath } from "#lib/server/images.ts"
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
import type { ClientForm } from "#lib/validate.ts"
import { form, getRequestEvent } from "$app/server"

const schema = type({
	"description?": "0 <= string <= 1000",
	"forSale?": "boolean",
	id: "string",
	// This is how I show my love
	// I made it in my mind because
	// I blame it on my ADD, baby
	name: "3 <= string <= 50",
	price: "0 <= number.integer <= 999",
})

const reuploadSchema = type({
	asset: formFile,
	id: "string",
})

// Hats, gear, animations, heads and limbs
const modelTypes = Object.freeze(
	new Set([8, 17, 19, 24, 25, 26, 27, 28, 29, 30, 31, 42])
)

/** Checks that a reuploaded file is the right kind for the asset's type. Returns why it isn't, or nothing if it is. */
async function reuploadProblem(
	asset: AssetCheck,
	file: File,
	buf: ArrayBuffer,
	permissionLevel: number
): Promise<string | undefined> {
	// items with textures (t-shirts, clothing, decals, faces) and images themselves must be actual images
	if (asset.imageAssetId || asset.type === 1)
		return (await isImage(file)) ? undefined : "File must be an image"
	// natively rich formats: only accept files whose magic bytes match the asset type
	if (modelTypes.has(asset.type))
		return isRobloxModel(buf) || isMesh(buf)
			? undefined
			: "File must be a Roblox mesh or model file"
	// Other types (such as Lua or plugins) have no format to check, so only staff can replace them
	if (permissionLevel < 3) return "Only staff can reupload this type of asset"
}

export const settingsForm: ClientForm<typeof schema.infer> = form(
	schema,
	async ({ id, description, forSale, name, price }, issues) => {
		const { asset, assetId, user } = await editableAsset(id, {
			forbidden: "You do not have permission to edit this asset",
			minLevel: 4,
		})

		if (forSale) {
			const { fetch: f } = getRequestEvent()
			const listing = await assetListing(f, assetId, asset.type)
			if (!listing.ok) error(500, economyConnFailed)
			if (listing.value.inPackage)
				return issues.forSale(m.catalog_package_item_for_sale())
		}

		const review = !autoApproveAssets(user.permissionLevel)
		const changed = await updateAsset({
			asset: Record("asset", assetId),
			description: filter(description || ""),
			forSale: Boolean(forSale),
			name: filter(name),
			price,
			review,
		})

		return {
			success:
				changed && review
					? "Asset data updated and is pending approval!"
					: "Asset data updated successfully!",
		}
	}
)

export const reuploadForm: ClientForm<typeof reuploadSchema.infer> = form(
	reuploadSchema,
	async ({ asset: file, id }, issues) => {
		const { fetch: f, getClientAddress } = getRequestEvent()

		if (file.size === 0) return issues.asset(m.catalog_upload_required())
		const { asset, assetId, user } = await editableAsset(id, {
			forbidden: "You do not have permission to edit this asset",
			minLevel: 4,
		})
		const sizeProblem = uploadSizeProblem(asset.type, file.size)
		if (sizeProblem) return issues.asset(sizeProblem)

		// packages are collections of assets and don't have a file of their own to replace
		if (asset.type === 32)
			return issues.asset("Packages cannot be reuploaded")

		// A texture is not in the review queue, so it can only be replaced through its item, which is
		if (asset.type === 1 && user.permissionLevel < 3)
			return issues.asset(m.catalog_reupload_texture())

		// a moderated asset can't be taken out of moderation by its owner reuploading it
		const allowModerated = user.permissionLevel >= 4
		if (asset.visibility === "Moderated" && !allowModerated)
			return issues.asset(m.catalog_reupload_moderated())

		// limited before reading and validating the file, so invalid-image spam still counts
		if (user.permissionLevel < 3) {
			const limit = ratelimitRemote(
				issues,
				"assetReupload",
				getClientAddress,
				30
			)
			if (limit) return limit
		}

		let buf: ArrayBuffer
		try {
			buf = await file.arrayBuffer()
		} catch (error) {
			console.error(error)
			return issues.asset(m.catalog_upload_failed())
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
			if (!prepared.ok) return issues.asset(prepared.problem)
			const visibility = autoApprove ? "Visible" : "Pending"
			try {
				const replaced = await replaceVersionedUpload(
					f,
					assetId,
					asset,
					assetType,
					prepared.bytes,
					upload,
					visibility
				)
				if (!replaced)
					return issues.asset(versionedReuploadChanged(assetType))
			} catch (error) {
				console.error("Asset reupload failed", error)
				return issues.asset(versionedUploadFailed(assetType))
			}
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
		if (problem) return issues.asset(problem)

		if (!fs.existsSync("../data/assets")) fs.mkdirSync("../data/assets")
		if (!fs.existsSync("../data/thumbnails"))
			fs.mkdirSync("../data/thumbnails")

		// Hide unreviewed content before replacing files at their live paths.
		if (
			!autoApprove &&
			!(await recordReupload({
				...upload,
				allowModerated,
				visibility: "Pending",
			}))
		)
			return issues.asset(m.catalog_reupload_moderated())

		const jobs: Promise<unknown>[] = []
		let saved = false

		try {
			switch (asset.type) {
				case 2: {
					// T-Shirt
					const [save, saveThumb] = await Promise.all([
						tShirt(file),
						tShirtThumbnail(buf),
					])
					jobs.push(
						save(asset.imageAssetId ?? assetId),
						saveThumb(assetId)
					)
					break
				}

				case 11:
				case 12: {
					// Shirt / Pants
					const save = await clothingAsset(file)
					jobs.push(save(asset.imageAssetId ?? assetId))
					break
				}

				case 13:
				case 18: {
					// Decal / Face
					const [save, saveThumb] = await Promise.all([
						imageAsset(file),
						thumbnail(buf),
					])
					jobs.push(
						save(asset.imageAssetId ?? assetId),
						saveThumb(assetId)
					)
					break
				}

				default: {
					// staff uploads (hats, gear, models etc.) are raw files with no linked image asset
					jobs.push(Bun.write(`../data/assets/${assetId}`, buf))
					break
				}
			}

			for (const job of await Promise.allSettled(jobs))
				if (job.status === "rejected") throw job.reason
			saved = true
		} catch (e) {
			console.log(e)
		}

		// A failed save can still have replaced one of the files
		await reuploadSaved(upload.asset)
		if (!saved) return issues.asset(m.catalog_upload_failed())

		// A failed replacement must never approve the previous file.
		if (
			autoApprove &&
			!(await recordReupload({
				...upload,
				allowModerated,
				visibility: "Visible",
			}))
		)
			return issues.asset(m.catalog_reupload_moderated())

		if ([11, 12].includes(asset.type))
			try {
				// The previous image must not stand in for the new one while it renders, or if that fails
				await fs.promises.rm(assetThumbnailPath(assetId), {
					force: true,
				})
				await requestRender(f, "Clothing", assetId)
			} catch (e) {
				console.log("Render request failed!")
				console.error(e)
			}

		return {
			success: autoApprove
				? m.catalog_reupload_approved()
				: m.catalog_reupload_submitted(),
		}
	}
)
