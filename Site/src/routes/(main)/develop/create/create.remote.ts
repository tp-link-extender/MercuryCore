import { randomInt } from "node:crypto"
import fs from "node:fs"
import { invalid, redirect } from "@sveltejs/kit"
import { type } from "arktype"
import {
	balance,
	createUnlimitedSourceAt,
	createUnlimitedSourceFree,
	type Outcome,
	prices,
} from "economy/api"
import { UnlimitedSource, User } from "economy/types"
import { assetPriceSchema } from "#lib/assetPrice.ts"
import { typeToNumber } from "#lib/assetTypes.ts"
import { m } from "#lib/paraglide/messages.js"
import { autoApproveAssets } from "#lib/permissionLevels.ts"
import { authorise } from "#lib/server/auth.ts"
import { chargePrepared } from "#lib/server/chargePrepared.ts"
import { createAsset, discardAsset } from "#lib/server/db/catalog.ts"
import filter from "#lib/server/filter.ts"
import { formFile } from "#lib/server/formFile.ts"
import { itemImages } from "#lib/server/imageAsset.ts"
import { ratelimitRemote } from "#lib/server/ratelimit.ts"
import requestRender from "#lib/server/requestRender.ts"
import {
	createVersionedUpload,
	isVersionedUploadType,
	prepareVersionedUpload,
	uploadSizeProblem,
	versionedUploadFailed,
} from "#lib/server/versionedAssetUpload.ts"
import { graphicAsset, isGraphicType } from "#lib/server/xmlAsset.ts"
import { assetNameTest } from "#lib/typeTests.ts"
import { encode } from "#lib/urlName.ts"
import type { ClientForm } from "#lib/validate.ts"
import { form, getRequestEvent } from "$app/server"
import assetTypes, { canCreateAssetType, isClothing } from "./assetTypes"

const schema = type({
	asset: formFile,
	"description?": "0 <= string <= 1000",
	"forSale?": "boolean",
	name: assetNameTest,
	price: assetPriceSchema,
	// Object.keys(assets) doesn't work
	type: type
		.enumerated(...assetTypes)
		// TODO: compare with the other method in admin creation flow
		.configure({
			problem: () => m.asset_type_invalid(),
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
			invalid(issues.type(m.develop_asset_type_forbidden()))
		const assetTypeId = typeToNumber[assetType]
		const sizeProblem = uploadSizeProblem(assetTypeId, asset.size)
		if (sizeProblem) invalid(issues.asset(sizeProblem))

		if (user.permissionLevel < 3) {
			const limit = ratelimitRemote(
				issues,
				"assetCreation",
				getClientAddress,
				30
			)
			if (limit) invalid(limit)
		}

		// Read the upload into memory before creating any Economy sources
		let buf: ArrayBuffer
		try {
			buf = await asset.arrayBuffer()
		} catch (e) {
			console.error(e)
			invalid(issues.asset(m.catalog_upload_failed()))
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
			if (!prepared.ok) invalid(issues.asset(prepared.problem))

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
				invalid(issues.asset(versionedUploadFailed(assetTypeId)))
			redirect(302, `/catalog/${createdId}/${encode(filteredName)}`)
		}

		let images: Awaited<ReturnType<typeof itemImages>>
		try {
			images = await itemImages(assetTypeId, asset, buf)
		} catch (e) {
			console.error(e)
			invalid(issues.asset(m.catalog_upload_failed()))
		}
		if (!images || !isGraphicType(assetType))
			invalid(issues.type(m.develop_asset_type_forbidden()))
		const { texture, thumb } = images

		const paid = user.permissionLevel < 3 && isClothing(assetType)
		if (paid) {
			// Avoid creating an unused texture source when the creator cannot afford the garment.
			const [funds, fees] = await Promise.all([balance(f, u), prices(f)])
			if (!funds.ok || !fees.ok)
				invalid(issues(m.economy_balance_unavailable()))
			if (funds.value < fees.value.unlimitedSourcePrice)
				invalid(issues(m.develop_clothing_insufficient_funds()))
		}

		const createdImageAsset = await createUnlimitedSourceFree(f, u)
		if (!createdImageAsset.ok) invalid(issues(m.catalog_upload_failed()))

		const imageAssetId = createdImageAsset.value.ID
		let id: number
		// A paid source is only bought once the asset is ready, under an ID chosen here. If the ID is already in use, then storing the asset fails before anything is charged
		if (paid) id = randomInt(100_000_000, 1_000_000_000)
		else {
			const created = await createUnlimitedSourceFree(f, u)
			if (!created.ok) invalid(issues(m.catalog_upload_failed()))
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
		if (!stored) invalid(issues(m.asset_create_failed()))

		let outcome: Outcome
		try {
			outcome = await chargePrepared(
				async () => {
					await graphicAsset(assetType, imageAssetId, id)
					await Promise.all([texture(imageAssetId), thumb?.(id)])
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
			invalid(issues(m.asset_save_files_failed()))
		}
		if (outcome === "rejected") invalid(issues(m.catalog_upload_failed()))
		if (outcome === "unknown") {
			console.error("Clothing payment not confirmed", id)
			invalid(issues(m.economy_creation_unconfirmed()))
		}

		// A render request is best effort, as the asset is already usable without it
		if ([11, 12].includes(assetTypeId))
			try {
				await requestRender(f, "Clothing", id)
			} catch (e) {
				console.error("Rendering images failed!")
				console.error(e)
			}

		redirect(302, `/catalog/${id}/${encode(filteredName)}`)
	}
)
