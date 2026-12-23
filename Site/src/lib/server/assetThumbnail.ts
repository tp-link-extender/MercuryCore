import { mkdir, rename, rm, writeFile } from "node:fs/promises"
import { dirname, resolve } from "node:path"

import { validateThumbnail } from "./placeThumbnail.ts"

/** Publishes a validated asset thumbnail atomically if the asset is still current. */
export async function saveAssetThumbnail(
	path: string,
	image: Uint8Array,
	isCurrent: () => Promise<boolean>
): Promise<boolean> {
	// The Orbiter resizes the 1024 × 1024 capture to its body resolution before forwarding it.
	await validateThumbnail(image, 420, 420, "asset")
	if (!(await isCurrent())) return false
	const destination = resolve(path)
	const directory = dirname(destination)
	const temporary = resolve(directory, `.asset-${crypto.randomUUID()}.tmp`)
	await mkdir(directory, { recursive: true })
	try {
		await writeFile(temporary, image, { flag: "wx" })
		await rename(temporary, destination)
	} finally {
		await rm(temporary, { force: true })
	}
	return true
}

/** Checks that a mesh or model render still represents the current asset and can be shown. */
export const assetThumbnailCurrent = (
	asset:
		| { type: number; visibility: string; fileVersion?: string | null }
		| undefined,
	assetType: 4 | 10,
	version?: string | null
): boolean =>
	asset?.type === assetType &&
	(assetType === 4
		? asset.visibility === "Pending" || asset.visibility === "Visible"
		: asset.visibility === "Visible") &&
	(asset.fileVersion ?? null) === (version ?? null)
