import { error, redirect } from "@sveltejs/kit"
import { assetRegex } from "#lib/paramTests.ts"
import { authorise } from "#lib/server/auth.ts"
import { assetIconOf } from "#lib/server/db/catalog.ts"
import { thumbnail, tShirtThumbnail } from "#lib/server/imageAsset.ts"
import { imageResponse } from "#lib/server/imageResponse.ts"
import type { RequestEvent } from "./$types"

const noRenderTypes = Object.freeze([1])

export async function GET({ locals, params, request, url }: RequestEvent) {
	const { user } = await authorise(locals)
	// checked here rather than in a route matcher, so a malformed id gets the same JSON 404 as a missing asset
	if (!assetRegex.test(params.id)) error(404, "Not Found")
	const id = Number(params.id)
	const asset = await assetIconOf(id)
	if (!asset) error(404, "Not Found")

	if (asset.visibility === "Moderated") redirect(302, "/moderated.svg")
	// If the asset is pending review
	if (asset.visibility !== "Visible" && user.permissionLevel < 4)
		redirect(302, "/error/mQuestion.svg")

	const dirs = ["thumbnails"]
	if (noRenderTypes.includes(asset.type)) dirs.push("assets") // load from assets dir as well

	// Only a thumbnail can be versioned, as the assets directory holds the item's own file, which isn't written when the thumbnail is
	const versioned = url.searchParams.has("v")
	for (const dir of dirs) {
		const file = Bun.file(`../data/${dir}/${id}`)
		if (await file.exists())
			return imageResponse(request, file, {
				immutable: versioned && dir === "thumbnails",
			})
	}

	// If the asset is visible, but the file doesn't exist (waiting for RCC?)
	switch (asset.type) {
		case 2: {
			// Recreate the T-Shirt thumbnail
			const file = Bun.file(`../data/assets/${asset.imageAssetId}`)
			if (await file.exists())
				void tShirtThumbnail(await file.arrayBuffer()).then(f => f(id))
			break
		}
		case 18: {
			// Recreate the icon thumbnail
			const file = Bun.file(`../data/assets/${asset.imageAssetId}`)
			if (await file.exists())
				void thumbnail(await file.arrayBuffer()).then(f => f(id))
			break
		}
	}

	redirect(302, "/dots.png")
}
