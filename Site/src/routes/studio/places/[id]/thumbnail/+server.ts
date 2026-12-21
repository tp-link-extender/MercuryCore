import { error } from "@sveltejs/kit"
import { Place } from "economy/types"
import sharp from "sharp"
import { assetRegex } from "#lib/paramTests.ts"
import config from "#lib/server/config.ts"
import { studioPlacesOf } from "#lib/server/db/places.ts"
import { economyConnFailed, ownsItem } from "#lib/server/economy.ts"
import { placeIconPath } from "#lib/server/images.ts"
import type { RequestEvent } from "./$types"

// Studio's Qt WebKit cannot decode the AVIF files used by Site.
async function jpeg(path: string): Promise<Uint8Array<ArrayBuffer>> {
	const data = await sharp(path)
		.resize(480, 270)
		.jpeg({ quality: 84 })
		.toBuffer()
	return new Uint8Array(data)
}

const defaults = new Map<string, Uint8Array<ArrayBuffer>>()
async function preview(id: number): Promise<Uint8Array<ArrayBuffer>> {
	const icon = placeIconPath(id)
	if (await Bun.file(icon).exists())
		try {
			return await jpeg(icon)
		} catch (err) {
			console.error("Failed to read Studio place icon", id, err)
		}

	const thumbnails = config.Images.DefaultPlaceThumbnails
	const path = `../Assets/${thumbnails[id % thumbnails.length]}`
	let image = defaults.get(path)
	if (!image) {
		image = await jpeg(path)
		defaults.set(path, image)
	}
	return image
}

export async function GET({
	locals,
	fetch: f,
	params,
}: RequestEvent): Promise<Response> {
	if (!locals.session || !locals.user || locals.moderated)
		error(403, "Forbidden")
	if (!assetRegex.test(params.id)) error(404, "Not Found")
	const id = Number(params.id)
	const owned = await ownsItem(f, locals.user.id, new Place(id))
	if (!owned.ok) error(503, economyConnFailed)
	if (!owned.value || (await studioPlacesOf([id])).length === 0)
		error(404, "Not Found")
	return new Response(await preview(id), {
		headers: {
			"cache-control": "private, no-store",
			"content-type": "image/jpeg",
		},
	})
}
