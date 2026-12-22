import { error } from "@sveltejs/kit"
import { type } from "arktype"
import { buyLimitedAsset, buyPackage, buyUnlimitedAsset } from "economy/api"
import { LimitedSource, PackageSource, User } from "economy/types"
import { m } from "#lib/paraglide/messages.js"
import { fileVersionMatches, readMeshFile } from "#lib/server/assetDelivery.ts"
import { authorise } from "#lib/server/auth.ts"
import { assetType, assetVisibility } from "#lib/server/db/assets.ts"
import { assetFind, assetForSale } from "#lib/server/db/catalog.ts"
import { createComment } from "#lib/server/db/comments.ts"
import { notify } from "#lib/server/db/notifications.ts"
import { find } from "#lib/server/db/records.ts"
import { renderTypeOf } from "#lib/server/db/renders.ts"
import {
	assetListing,
	assetOwner,
	economyConnFailed,
} from "#lib/server/economy.ts"
import filter from "#lib/server/filter.ts"
import { ratelimitRemote } from "#lib/server/ratelimit.ts"
import requestRender from "#lib/server/requestRender.ts"
import { isPublishingAsset } from "#lib/server/stagedAssetFile.ts"
import { Record } from "#lib/server/surreal.ts"
import { encode } from "#lib/urlName.ts"
import type { ClientForm } from "#lib/validate.ts"
import { form, getRequestEvent } from "$app/server"

const commentSchema = type({
	content: "1 <= string <= 1000",
	id: "string",
})

export const commentForm: ClientForm<typeof commentSchema.infer> = form(
	commentSchema,
	async ({ content: unfiltered, id: assetId }, issues) => {
		const { fetch: f, locals, getClientAddress } = getRequestEvent()
		const { user } = await authorise(locals)

		const content = unfiltered.trim()
		if (!content) return issues.content("Comment must have content")

		const limit = ratelimitRemote(issues, "comment", getClientAddress, 5)
		if (limit) return limit

		const id = Number(assetId)
		const assetKind = await assetType(id)
		if (assetKind === undefined) error(404)
		// Only approved assets can be commented on, so a hidden asset can't be used to send notifications or leak its name through a comment
		if ((await assetVisibility(id)) !== "Visible") error(404)

		let ownerId: string | null = null
		const owner = await assetOwner(f, id, assetKind)
		if (!owner.ok) console.error("asset owner lookup failed")
		else ownerId = owner.value?.id ?? null

		const filtered = filter(content)

		const newCommentId = await createComment({
			content: filtered,
			type: ["asset", id],
			user: Record("user", user.id),
		})

		if (ownerId && user.id !== ownerId)
			await notify(
				Record("user", user.id),
				Record("user", ownerId),
				"AssetComment",
				`${user.username} commented on your asset: ${filtered}`,
				newCommentId
			)
	}
)

const buySchema = type({
	id: "string",
	price: "string",
})

export const buyForm: ClientForm<typeof buySchema.infer> = form(
	buySchema,
	async ({ id: assetId, price: shownPrice }, issues) => {
		const { fetch: f, locals } = getRequestEvent()
		const { user } = await authorise(locals)

		const id = Number(assetId)
		const assetExists = await find("asset", id)
		if (!assetExists) error(404)

		const asset = await assetForSale(id)
		if (!asset) error(404, "Not Found")
		if (asset.visibility !== "Visible")
			error(400, "This item hasn't been approved yet")
		// Images are the textures of other items, and older ones were created as for sale
		if (!asset.forSale || asset.type === 1)
			error(400, "This item is not for sale")

		// The buyer confirms the price they were shown, so a price change after they opened the dialog can't charge them more
		if (shownPrice !== String(asset.price))
			return issues(
				"This item's price has changed. Reload the page to see the new price."
			)

		// resolve the owner before charging, so a notification lookup can't fail after a successful purchase
		const listing = await assetListing(f, id, asset.type)
		if (!listing.ok) error(500, economyConnFailed)
		const { owner, source } = listing.value

		const u = new User(user.id)
		// packages are sold through the Economy service as a bundle: the buyer pays once and receives the package plus everything inside it, so there's nothing to write here
		const price = BigInt(asset.price)
		const ok =
			source instanceof PackageSource
				? await buyPackage(f, u, source, price)
				: source instanceof LimitedSource
					? await buyLimitedAsset(f, u, source, price, 1n)
					: await buyUnlimitedAsset(f, u, source, price)
		if (!ok) return issues("Purchase failed")

		if (owner && user.id !== owner.id)
			await notify(
				Record("user", user.id),
				Record("user", owner.id),
				"ItemPurchase",
				`${user.username} just purchased your item ${asset.name}`,
				String(id)
			)
	}
)

const rerenderSchema = type({
	id: "string",
})

export const rerenderForm = form(rerenderSchema, async ({ id: assetId }) => {
	const { fetch: f, locals } = getRequestEvent()
	await authorise(locals, 5)

	const id = Number(assetId)
	const asset = await assetFind(id)
	if (!asset) error(404, "Not Found")
	if (asset.visibility === "Moderated")
		error(400, "Can't rerender a moderated asset")
	if (asset.type === 10 && asset.visibility !== "Visible")
		error(400, m.model_rerender_pending())

	if (asset.type === 4) {
		const bytes = await readMeshFile(id)
		if (
			!asset.fileVersion ||
			!bytes ||
			!fileVersionMatches(bytes, asset.fileVersion) ||
			isPublishingAsset(id)
		)
			error(409, m.mesh_review_stale())
	}
	const renderType = renderTypeOf(asset.type)
	if (!renderType) error(400, "Can't rerender this type of asset")

	try {
		await requestRender(f, renderType, id)
		return {
			icon: `/catalog/${id}/${encode(asset.name)}/icon?r=${Math.random()}`,
		}
	} catch (e) {
		console.error(e)
		error(500, "Failed to request render")
	}
})
