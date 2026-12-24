import { error, invalid } from "@sveltejs/kit"
import { type } from "arktype"
import { m } from "#lib/paraglide/messages.js"
import { meshRerenderAllowed, readMeshFile } from "#lib/server/assetDelivery.ts"
import { authorise } from "#lib/server/auth.ts"
import { assetType, assetVisibility } from "#lib/server/db/assets.ts"
import { assetFind } from "#lib/server/db/catalog.ts"
import { createComment } from "#lib/server/db/comments.ts"
import { notify } from "#lib/server/db/notifications.ts"
import { renderTypeOf } from "#lib/server/db/renders.ts"
import { assetOwner } from "#lib/server/economy.ts"
import filter from "#lib/server/filter.ts"
import { purchaseAsset } from "#lib/server/purchaseAsset.ts"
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
	async (
		{ content: unfiltered, id: assetId },
		issues
	): Promise<undefined> => {
		const { fetch: f, locals, getClientAddress } = getRequestEvent()
		const { user } = await authorise(locals)

		const content = unfiltered.trim()
		if (!content) invalid(issues.content("Comment must have content"))

		const limit = ratelimitRemote(issues, "comment", getClientAddress, 5)
		if (limit) invalid(limit)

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
	// Pages opened before this was added don't send it
	"purchaseId?": "string.uuid",
})

export const buyForm: ClientForm<typeof buySchema.infer> = form(
	buySchema,
	async (
		{ id: assetId, price: shownPrice, purchaseId = crypto.randomUUID() },
		issues
	) => {
		const { fetch: f, locals } = getRequestEvent()
		const { user } = await authorise(locals)

		const result = await purchaseAsset(
			f,
			user,
			Number(assetId),
			shownPrice,
			purchaseId.toLowerCase()
		)
		if (result === "changed")
			return issues(
				"This item's price has changed. Reload the page to see the new price."
			)
		if (result === "rejected") return issues("Purchase failed")
		if (result === "unknown")
			return issues(m.economy_purchase_unconfirmed())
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
		if (isPublishingAsset(id) || !meshRerenderAllowed(asset, bytes))
			error(409, m.mesh_rerender_unavailable())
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
