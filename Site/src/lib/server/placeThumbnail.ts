import { rm } from "node:fs/promises"
import sharp from "sharp"
import type { PlaceViewPublication } from "./db/places.ts"
import type { ThumbnailPublication } from "./db/renders.ts"
import { assertImagePixelLimit, readSafeImageBuffer } from "./imagePixels.ts"
import { placeIconPath, placeThumbnailPath } from "./images.ts"

export class InvalidThumbnailError extends Error {
	override name = "InvalidThumbnailError"
}

export const preparePlaceThumbnail = async (file: File): Promise<Uint8Array> =>
	sharp(await readSafeImageBuffer(file), { failOn: "warning" })
		.rotate()
		.resize(1280, 720, { fit: "cover", position: "centre" })
		.png()
		.toBuffer()

export async function validateThumbnail(
	image: Uint8Array,
	width = 1280,
	height = 720,
	assetType = "place"
): Promise<void> {
	try {
		const png = sharp(image, { failOn: "warning" })
		const metadata = await png.metadata()
		assertImagePixelLimit(metadata)
		if (
			metadata.format !== "png" ||
			metadata.width !== width ||
			metadata.height !== height ||
			(metadata.pages ?? 1) !== 1
		)
			throw new Error(
				`Unexpected ${assetType} thumbnail format or dimensions`
			)
		// Reading the header alone does not detect truncated pixel data.
		await png.raw().toBuffer()
	} catch (cause) {
		throw new InvalidThumbnailError(`Invalid ${assetType} thumbnail`, {
			cause,
		})
	}
}

const removeImage = (path: string): Promise<void> =>
	rm(path, { force: true }).catch(err =>
		console.error("Failed to remove unused place image", path, err)
	)

async function writeImage(path: string, image: Uint8Array): Promise<void> {
	if ((await Bun.write(path, image)) !== image.length)
		throw new Error("Incomplete place image")
}

export async function savePlaceImages(
	id: number,
	{ icon, thumbnail }: { icon?: Uint8Array; thumbnail?: Uint8Array },
	publish: (version: string) => Promise<PlaceViewPublication>,
	directory?: string
): Promise<boolean> {
	// Both files stay private to this save until the transaction switches their versions together.
	const version = crypto.randomUUID()
	const iconPath = placeIconPath(id, version, directory)
	const thumbnailPath = placeThumbnailPath(id, version, directory)
	try {
		if (icon) await writeImage(iconPath, icon)
		if (thumbnail) await writeImage(thumbnailPath, thumbnail)
	} catch (err) {
		if (icon) await removeImage(iconPath)
		if (thumbnail) await removeImage(thumbnailPath)
		throw err
	}

	// A lost database acknowledgement can still mean that the new files are live.
	const { published, previous, previousIcon } = await publish(version)
	if (icon)
		await removeImage(
			published ? placeIconPath(id, previousIcon, directory) : iconPath
		)
	if (thumbnail)
		await removeImage(
			published
				? placeThumbnailPath(id, previous, directory)
				: thumbnailPath
		)
	return published
}

export async function savePlaceThumbnail(
	id: number,
	image: Uint8Array,
	publish: (version: string) => Promise<ThumbnailPublication>,
	directory?: string
): Promise<void> {
	await validateThumbnail(image)
	await savePlaceImages(id, { thumbnail: image }, publish, directory)
}
