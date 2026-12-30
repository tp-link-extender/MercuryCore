import { rm, stat } from "node:fs/promises"
import type { PlacePreview } from "./db/places.ts"

export const avatarPath = (account: string, version?: string): string =>
	`../data/avatars/${account}${version ? `-${version}` : ""}`

export async function removeAvatarFiles(
	account: string,
	version?: string
): Promise<void> {
	const path = avatarPath(account, version)
	for (const suffix of ["-head.png", "-body.png", ".glb"])
		await rm(`${path}${suffix}`, { force: true }).catch(err =>
			console.error("Failed to remove old avatar", err)
		)
}

/** The file a place's icon is uploaded to, which the place's icon route serves. */
export const placeIconPath = (
	id: number,
	version?: string,
	directory = "../data/icons"
): string => `${directory}/${id}${version ? `-${version}` : ""}.avif`

export const placeThumbnailPath = (
	id: number,
	version?: string,
	directory = "../data/thumbnails"
): string => `${directory}/place-${id}${version ? `-${version}` : ""}`

// A missing version normally selects a legacy unversioned file. Never do that for a hidden upload.
export function placePreviewPath(
	id: number,
	place: PlacePreview
): string | undefined {
	if (
		place.customThumbnail &&
		(place.thumbnailVisibility !== "Visible" || !place.thumbnailVersion)
	)
		return
	return placeThumbnailPath(id, place.thumbnailVersion)
}

/** The file an asset's thumbnail is written to, which the asset's icon route serves. */
export const assetThumbnailPath = (id: number, version?: string): string =>
	`../data/thumbnails/${id}${version ? `-${version}` : ""}`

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

export type PlaceIconRow<T> = Omit<T, "iconVersion"> & { iconVersion?: string }

/**
 * Adds the version of each place's icon, for the place's icon URL.
 * @param places The places to add versions to, which must have an id.
 */
export const withPlaceIconVersions = <
	T extends { id: number; iconVersion?: string },
>(
	places: T[]
): Promise<(T & { iconVersion: string })[]> =>
	Promise.all(
		places.map(async place => ({
			...place,
			iconVersion:
				place.iconVersion ??
				(await fileVersion(placeIconPath(place.id))),
		}))
	)

/**
 * Adds the version of each asset's thumbnail, for the asset's icon URL.
 * @param assets The assets to add versions to, which must have an id.
 */
export const withAssetIconVersions = <
	T extends { id: number; fileVersion?: string },
>(
	assets: T[]
): Promise<(T & { iconVersion: string })[]> =>
	Promise.all(
		assets.map(async asset => ({
			...asset,
			iconVersion: await fileVersion(
				assetThumbnailPath(asset.id, asset.fileVersion)
			),
		}))
	)
