import { error, redirect } from "@sveltejs/kit"
import { assetRegex } from "#lib/paramTests.ts"
import { authorise } from "#lib/server/auth.ts"
import { assetIconOf } from "#lib/server/db/catalog.ts"
import { thumbnail, tShirtThumbnail } from "#lib/server/imageAsset.ts"
import { imageResponse } from "#lib/server/imageResponse.ts"
import { assetThumbnailPath } from "#lib/server/images.ts"
import type { RequestEvent } from "./$types"

const noRenderTypes = Object.freeze([1])

async function recreateThumbnail(
	id: number,
	imageAssetId: number,
	prepare: typeof thumbnail | typeof tShirtThumbnail
): Promise<void> {
	const image = Bun.file(`../data/assets/${imageAssetId}`)
	if (!(await image.exists())) return
	const save = await prepare(await image.arrayBuffer())
	await save(id)
}

export async function GET({ locals, params, request, url }: RequestEvent) {
	const { user } = await authorise(locals)
	// checked here rather than in a route matcher, so a malformed id gets the same JSON 404 as a missing asset
	if (!assetRegex.test(params.id)) error(404, "Not Found")
	const id = Number(params.id)
	const asset = await assetIconOf(id)
	if (!asset) error(404, "Not Found")

	if (asset.visibility === "Moderated") redirect(302, "/moderated.svg")
	// Catalog managers and above can request the actual pending image from the review queue.
	const review =
		asset.visibility === "Pending" &&
		asset.type !== 3 &&
		user.permissionLevel >= 3 &&
		url.searchParams.get("review") === "1"
	if (asset.visibility !== "Visible" && !review)
		redirect(302, "/error/mQuestion.svg")

	if (asset.type === 3) redirect(302, "/audio.png")
	if (asset.type === 5) redirect(302, "/script.png")
	if (asset.type === 4 || asset.type === 10) {
		const version = asset.fileVersion
		if (
			review &&
			(asset.type === 10 ||
				!version ||
				url.searchParams.get("version") !== version)
		)
			redirect(302, "/error/mQuestion.svg")
		if (version) {
			const preview = Bun.file(assetThumbnailPath(id, version), {
				type: "image/png",
			})
			const exists = await preview.exists()
			const current = await assetIconOf(id)
			if (
				current?.type !== asset.type ||
				current.visibility !== asset.visibility ||
				current.fileVersion !== version
			)
				redirect(302, "/error/mQuestion.svg")
			if (!exists) redirect(302, "/dots.png")
			return imageResponse(request, preview)
		}
	}

	const dirs = ["thumbnails"]
	if (noRenderTypes.includes(asset.type)) dirs.push("assets") // load from assets dir as well

	// Only a thumbnail can be versioned, as the assets directory holds the item's own file, which isn't written when the thumbnail is
	const versioned =
		!review &&
		asset.type !== 4 &&
		asset.type !== 10 &&
		url.searchParams.has("v")
	for (const dir of dirs) {
		const file = Bun.file(`../data/${dir}/${id}`)
		if (await file.exists())
			return imageResponse(request, file, {
				immutable: versioned && dir === "thumbnails",
			})
	}

	// If the asset is visible, but the file doesn't exist (waiting for RCC?)
	const prepare =
		asset.type === 2
			? tShirtThumbnail
			: asset.type === 18
				? thumbnail
				: undefined
	// Runs in the background. An unhandled rejection would stop the whole Site, so a failure is caught here.
	if (prepare)
		recreateThumbnail(id, asset.imageAssetId, prepare).catch(err =>
			console.error("Failed to recreate asset thumbnail", id, err)
		)

	redirect(302, "/dots.png")
}
