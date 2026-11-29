import { error, redirect } from "@sveltejs/kit"
import { authorise } from "#lib/server/auth.ts"
import { assetIconOf } from "#lib/server/db/catalog.ts"
import { thumbnail, tShirtThumbnail } from "#lib/server/imageAsset.ts"
import { imageResponse } from "#lib/server/imageResponse.ts"
import type { RequestEvent } from "./$types"

const noRenderTypes = Object.freeze([1])

export async function GET({ locals, params, request }: RequestEvent) {
	const { user } = await authorise(locals)
	const id = Number(params.id)
	const asset = await assetIconOf(id)
	if (!asset) error(404, "Not Found")

	if (asset.visibility === "Moderated") redirect(302, "/moderated.svg")
	// If the asset is pending review
	if (asset.visibility !== "Visible" && user.permissionLevel < 4)
		redirect(302, "/error/mQuestion.svg")

	const dirs = ["thumbnails"]
	if (noRenderTypes.includes(asset.type)) dirs.push("assets") // load from assets dir as well

	for (const f of dirs.map(d => `../data/${d}/${id}`)) {
		const file = Bun.file(f)
		if (await file.exists()) return imageResponse(request, file)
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
