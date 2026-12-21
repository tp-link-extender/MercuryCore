import sharp from "sharp"
import config from "#lib/server/config.ts"
import { placeThumbnailPath } from "#lib/server/images.ts"
import { ownedPlace } from "../ownedPlace.ts"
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
async function preview(
	id: number,
	thumbnailVersion?: string
): Promise<Uint8Array<ArrayBuffer>> {
	const thumbnail = placeThumbnailPath(id, thumbnailVersion)
	if (await Bun.file(thumbnail).exists())
		try {
			return await jpeg(thumbnail)
		} catch (err) {
			console.error("Failed to read Studio place thumbnail", id, err)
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

export async function GET(event: RequestEvent): Promise<Response> {
	const { id, thumbnailVersion } = await ownedPlace(event)
	return new Response(await preview(id, thumbnailVersion), {
		headers: {
			"cache-control": "private, no-store",
			"content-type": "image/jpeg",
		},
	})
}
