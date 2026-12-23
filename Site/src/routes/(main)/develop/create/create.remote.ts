import { randomInt } from "node:crypto"
import fs from "node:fs"
import { redirect } from "@sveltejs/kit"
import { type } from "arktype"
import {
	balance,
	createUnlimitedSourceAt,
	createUnlimitedSourceFree,
	type Outcome,
	prices,
} from "economy/api"
import { UnlimitedSource, User } from "economy/types"
import { typeToNumber } from "#lib/assetTypes.ts"
import { m } from "#lib/paraglide/messages.js"
import { autoApproveAssets } from "#lib/permissionLevels.ts"
import { authorise } from "#lib/server/auth.ts"
import { chargePrepared } from "#lib/server/chargePrepared.ts"
import { createAsset, discardAsset } from "#lib/server/db/catalog.ts"
import filter from "#lib/server/filter.ts"
import { formFile } from "#lib/server/formFile.ts"
import {
	clothingAsset,
	imageAsset,
	thumbnail,
	tShirt,
	tShirtThumbnail,
} from "#lib/server/imageAsset.ts"
import { ratelimitRemote } from "#lib/server/ratelimit.ts"
import requestRender from "#lib/server/requestRender.ts"
import {
	createVersionedUpload,
	isVersionedUploadType,
	prepareVersionedUpload,
	uploadSizeProblem,
	versionedUploadFailed,
} from "#lib/server/versionedAssetUpload.ts"
import { graphicAsset } from "#lib/server/xmlAsset.ts"
import { encode } from "#lib/urlName.ts"
import type { ClientForm } from "#lib/validate.ts"
import { form, getRequestEvent } from "$app/server"
import assetTypes, { canCreateAssetType, isClothing } from "./assetTypes"

const schema = type({
	asset: formFile,
	"description?": "0 <= string <= 1000",
	"forSale?": "boolean",
	name: "3 <= string <= 50",
	price: "0 <= number.integer <= 999",
	// Object.keys(assets) doesn't work
	type: type
		.enumerated(...assetTypes)
		// TODO: compare with the other method in admin creation flow
		.configure({
			problem: "must be a valid asset type",
		}),
})

export const formData: ClientForm<typeof schema.infer> = form(
	schema,
	async (
		{ type: assetType, name, description, price, asset, forSale = false },
		issues
	) => {
		const { fetch: f, locals, getClientAddress } = getRequestEvent()
		const { user } = await authorise(locals)

		if (!canCreateAssetType(assetType, user.permissionLevel))
			return issues.type(m.develop_asset_type_forbidden())
		const assetTypeId = typeToNumber[assetType]
		const sizeProblem = uploadSizeProblem(assetTypeId, asset.size)
		if (sizeProblem) return issues.asset(sizeProblem)

		if (user.permissionLevel < 3) {
			const limit = ratelimitRemote(
				issues,
				"assetCreation",
				getClientAddress,
				30
			)
			if (limit) return limit
		}

		// Read the upload into memory before creating any Economy sources
		let buf: ArrayBuffer
		try {
			buf = await asset.arrayBuffer()
		} catch (e) {
			console.error(e)
			return issues.asset(m.catalog_upload_failed())
		}

		const u = new User(user.id)

		const filteredName = filter(name)
		const visibility = autoApproveAssets(user.permissionLevel)
			? "Visible"
			: "Pending"

		if (isVersionedUploadType(assetTypeId)) {
			const prepared = await prepareVersionedUpload(
				assetTypeId,
				asset,
				buf
			)
			if (!prepared.ok) return issues.asset(prepared.problem)

			let createdId: number | undefined
			try {
				createdId = await createVersionedUpload(
					f,
					prepared.bytes,
					async () => {
						const created = await createUnlimitedSourceFree(f, u)
						if (created.ok) return created.value.ID
					},
					{
						assetType: assetTypeId,
						description: description && filter(description),
						forSale,
						name: filteredName,
						price,
						visibility,
					}
				)
			} catch (error) {
				console.error(`${assetType} upload failed`, error)
			}
			if (createdId === undefined)
				return issues.asset(versionedUploadFailed(assetTypeId))
			redirect(302, `/catalog/${createdId}/${encode(filteredName)}`)
		}

		if (!fs.existsSync("../data/assets")) fs.mkdirSync("../data/assets")
		if (!fs.existsSync("../data/thumbnails"))
			fs.mkdirSync("../data/thumbnails")

		let saveImages: ((id: number) => Promise<number> | Promise<void>)[] = []
		let render: ((id: number) => Promise<void>) | undefined

		try {
			switch (assetType) {
				case "T-Shirt":
					saveImages = await Promise.all([
						tShirt(asset),
						tShirtThumbnail(buf),
					])
					break

				case "Shirt":
				case "Pants":
					saveImages[0] = await clothingAsset(asset)
					render = id => requestRender(f, "Clothing", id)
					break

				case "Decal":
				case "Face":
					saveImages = await Promise.all([
						imageAsset(asset),
						thumbnail(buf),
					])
					break
				case "Audio":
				case "Mesh":
				case "Model":
				case "Script":
					return issues.type(m.develop_asset_type_forbidden())
			}
		} catch (e) {
			console.error(e)
			return issues.asset(m.catalog_upload_failed())
		}

		const paid = user.permissionLevel < 3 && isClothing(assetType)
		if (paid) {
			// Avoid creating an unused texture source when the creator cannot afford the garment.
			const [funds, fees] = await Promise.all([balance(f, u), prices(f)])
			if (!funds.ok || !fees.ok)
				return issues(m.economy_balance_unavailable())
			if (funds.value < fees.value.unlimitedSourcePrice)
				return issues(m.develop_clothing_insufficient_funds())
		}

		const createdImageAsset = await createUnlimitedSourceFree(f, u)
		if (!createdImageAsset.ok) return issues(m.catalog_upload_failed())

		const imageAssetId = createdImageAsset.value.ID
		let id: number
		// A paid source is only bought once the asset is ready, under an ID chosen here. If the ID is already in use, then storing the asset fails before anything is charged
		if (paid) id = randomInt(100_000_000, 1_000_000_000)
		else {
			const created = await createUnlimitedSourceFree(f, u)
			if (!created.ok) return issues(m.catalog_upload_failed())
			id = created.value.ID
		}

		let stored = false
		try {
			stored = await createAsset({
				assetType: assetTypeId,
				description: description && filter(description),
				forSale,
				id,
				imageAssetId,
				name: filteredName,
				price,
				visibility,
			})
		} catch (e) {
			console.error(e)
		}
		if (!stored) return issues("Failed to create asset")

		let outcome: Outcome
		try {
			outcome = await chargePrepared(
				async () => {
					await graphicAsset(assetType, imageAssetId, id)
					await Promise.all([
						saveImages[0](imageAssetId),
						saveImages[1]?.(id),
					])
				},
				() =>
					paid
						? createUnlimitedSourceAt(f, u, new UnlimitedSource(id))
						: Promise.resolve("done"),
				async () => {
					await discardAsset(id, imageAssetId)
					await Promise.all(
						[
							`assets/${id}`,
							`assets/${imageAssetId}`,
							`thumbnails/${id}`,
						].map(path =>
							fs.promises.rm(`../data/${path}`, { force: true })
						)
					)
				}
			)
		} catch (e) {
			console.error("Saving asset files failed")
			console.error(e)
			return issues("Failed to save asset files")
		}
		if (outcome === "rejected") return issues(m.catalog_upload_failed())
		if (outcome === "unknown") {
			console.error("Clothing payment not confirmed", id)
			return issues(m.economy_creation_unconfirmed())
		}

		// A render request is best effort, as the asset is already usable without it
		if (render)
			try {
				await render(id)
			} catch (e) {
				console.error("Rendering images failed!")
				console.error(e)
			}

		redirect(302, `/catalog/${id}/${encode(filteredName)}`)
	}
)
