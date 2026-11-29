import { stat } from "node:fs/promises"

/** The file a place's icon is uploaded to, which the place's icon route serves. */
export const placeIconPath = (id: number): string => `../data/icons/${id}.avif`

/** The file an asset's thumbnail is written to, which the asset's icon route serves. */
export const assetThumbnailPath = (id: number): string =>
	`../data/thumbnails/${id}`

/**
 * Finds a version of a file that changes whenever the file is written, so it can go in an image's URL. A URL with a new version is a new address, so an old version can be cached forever.
 * @param path The file to find the version of.
 * @returns The version, or "0" when there is no file.
 */
export async function fileVersion(path: string): Promise<string> {
	try {
		const { mtimeMs, size } = await stat(path)
		return `${Math.trunc(mtimeMs)}-${size}`
	} catch {
		return "0"
	}
}
