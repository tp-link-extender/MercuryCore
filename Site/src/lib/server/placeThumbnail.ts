import { rm } from "node:fs/promises"
import sharp from "sharp"
import type { ThumbnailPublication } from "./db/renders.ts"
import { assertImagePixelLimit } from "./imagePixels.ts"
import { placeThumbnailPath } from "./images.ts"

export class InvalidThumbnailError extends Error {
	override name = "InvalidThumbnailError"
}

async function validateThumbnail(image: Uint8Array): Promise<void> {
	try {
		const png = sharp(image, { failOn: "warning" })
		const metadata = await png.metadata()
		assertImagePixelLimit(metadata)
		if (
			metadata.format !== "png" ||
			metadata.width !== 1280 ||
			metadata.height !== 720 ||
			(metadata.pages ?? 1) !== 1
		)
			throw new Error("Unexpected place thumbnail format or dimensions")
		// Reading the header alone does not detect truncated pixel data.
		await png.raw().toBuffer()
	} catch (cause) {
		throw new InvalidThumbnailError("Invalid place thumbnail", { cause })
	}
}

const removeThumbnail = (path: string): Promise<void> =>
	rm(path, { force: true }).catch(err =>
		console.error("Failed to remove unused place thumbnail", path, err)
	)

export async function savePlaceThumbnail(
	id: number,
	image: Uint8Array,
	publish: (version: string) => Promise<ThumbnailPublication>,
	directory?: string
): Promise<void> {
	await validateThumbnail(image)
	// Each callback writes its own file. Only the current task can switch the place to that file.
	const version = crypto.randomUUID()
	const path = placeThumbnailPath(id, version, directory)
	try {
		if ((await Bun.write(path, image)) !== image.length)
			throw new Error("Incomplete place thumbnail")
	} catch (err) {
		await removeThumbnail(path)
		throw err
	}

	// A lost database acknowledgement can still mean that the new image is live.
	const { published, previous } = await publish(version)
	await removeThumbnail(
		published ? placeThumbnailPath(id, previous, directory) : path
	)
}
