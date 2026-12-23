import { type RequestEvent, redirect } from "@sveltejs/kit"
import { m } from "#lib/paraglide/messages.js"
import { createdAssetIds } from "#lib/server/createdAssets.ts"
import { selectionPage } from "#lib/server/db/catalog.ts"
import { withAssetIconVersions } from "#lib/server/images.ts"
import { numericUserId } from "#lib/server/numericUserId.ts"
import { packageItemIds } from "#lib/server/packageItems.ts"
import { canCreateAssetType } from "../../(main)/develop/create/assetTypes.ts"
import { renderGallery } from "../places/gallery.ts"
import { withPreviews } from "../toolbox/previews.server.ts"
import { issueForm, revision } from "./models.server.ts"

export async function modelGallery(
	{ locals, fetch: f, params, url }: RequestEvent,
	create: boolean
): Promise<Response> {
	const { user, session, moderated } = locals
	if (!session || !user || moderated) redirect(303, "/studio/login")
	const shared = {
		account: numericUserId(user.id),
		creationIssue: canCreateAssetType("Model", user.permissionLevel)
			? undefined
			: m.develop_asset_type_forbidden(),
		legacy: url.searchParams.get("studio") === "2013",
		model: true,
	}
	if (create) {
		const publicationId = shared.creationIssue
			? undefined
			: issueForm(user.id, "0")
		return renderGallery(locals, user, {
			...shared,
			mode: "create",
			price: publicationId ? "0" : undefined,
			publicationId,
		})
	}
	try {
		const sources = await createdAssetIds(f, user.id, {
			includePackages: false,
		})
		if (!sources.ok) throw new Error("Inventory unavailable")
		const packages = new Set(await packageItemIds(f))
		const { models, page, pages } = await selectionPage(
			[...sources.value].filter(id => !packages.has(id)),
			Number(params.page ?? 1)
		)
		const previews = await withPreviews(
			await withAssetIconVersions(models),
			10
		)
		const places = previews.map(asset =>
			Object.assign(asset, { revision: revision(user.id, asset) })
		)
		return await renderGallery(locals, user, {
			...shared,
			mode: "publish",
			page,
			pages,
			places,
		})
	} catch (err) {
		console.error("Studio model gallery unavailable", err)
		return renderGallery(locals, user, { ...shared, mode: "publish" })
	}
}
